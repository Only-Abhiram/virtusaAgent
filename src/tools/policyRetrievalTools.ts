import { readdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { tool } from "@langchain/core/tools";
import { z } from "zod";

export type PolicyRule = {
  id: string;
  title: string;
  source: string;
  text: string;
};

const policyDirectory = join(process.cwd(), "bank_data", "policies");
const ruleHeading = /^##\s+([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+)\b\s*(.*)$/;
const stopWords = new Set([
  "a", "about", "am", "an", "and", "are", "can", "do", "for", "how", "i",
  "in", "is", "it", "me", "my", "need", "next", "of", "on", "or", "the",
  "to", "what", "when", "with", "you",
]);

function parsePolicyDocument(source: string, markdown: string): PolicyRule[] {
  const lines = markdown.split(/\r?\n/);
  const headings = lines.flatMap((line, index) => {
    const match = line.match(ruleHeading);
    return match
      ? [{ index, id: match[1], title: match[2].trim() || match[1] }]
      : [];
  });

  return headings.map((heading, index) => ({
    id: heading.id,
    title: heading.title,
    source,
    text: lines
      .slice(heading.index, headings[index + 1]?.index ?? lines.length)
      .join("\n")
      .trim(),
  }));
}

async function loadPolicyRules(): Promise<PolicyRule[]> {
  const files = (await readdir(policyDirectory, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => entry.name)
    .sort();

  if (files.length === 0) {
    throw new Error(`No policy Markdown files found in ${policyDirectory}`);
  }

  const documents = await Promise.all(
    files.map(async (file) => ({
      source: basename(file),
      markdown: await readFile(join(policyDirectory, file), "utf8"),
    })),
  );
  const rules = documents.flatMap(({ source, markdown }) =>
    parsePolicyDocument(source, markdown),
  );

  if (rules.length === 0) {
    throw new Error(`No ID-headed policy rules found in ${policyDirectory}`);
  }

  return rules;
}

function queryTokens(query: string): string[] {
  return (query.toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? [])
    .filter((token) => token.length > 1 && !stopWords.has(token));
}

function scoreRule(rule: PolicyRule, tokens: string[], query: string): number {
  const title = rule.title.toLowerCase();
  const id = rule.id.toLowerCase();
  const text = rule.text.toLowerCase();
  const source = rule.source.toLowerCase();
  let score = id === query.trim().toLowerCase() ? 100 : 0;

  for (const [index, token] of tokens.entries()) {
    const weight = Math.max(2, 10 - index * 2);
    if (id.includes(token)) score += weight * 2;
    if (title.includes(token)) score += weight * 2;
    if (source.includes(token)) score += weight;

    const occurrences = text.split(token).length - 1;
    score += Math.min(occurrences, 2) * weight;
  }

  return score;
}

export async function searchPolicyRules(query: string, limit = 5) {
  const tokens = queryTokens(query);
  if (tokens.length === 0) {
    return { status: "no_match", results: [] as PolicyRule[] };
  }

  const rules = await loadPolicyRules();
  const results = rules
    .map((rule) => ({ rule, score: scoreRule(rule, tokens, query) }))
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, limit)
    .map(({ rule }) => rule);

  return { status: results.length > 0 ? "ok" : "no_match", results };
}

export async function getPolicyRule(ruleId: string) {
  const rules = await loadPolicyRules();
  const rule = rules.find(
    (candidate) => candidate.id.toLowerCase() === ruleId.trim().toLowerCase(),
  );

  return rule
    ? { status: "ok", rule }
    : { status: "no_match", requestedRuleId: ruleId };
}

export const searchPolicyRulesTool = tool(
  async ({ query }) => JSON.stringify(await searchPolicyRules(query)),
  {
    name: "search_policy_rules",
    description:
      "Search the bank's policy rules by topic or exact rule ID. Returns matching rule IDs, source filenames, and full rule text.",
    schema: z.object({
      query: z.string().min(2).describe("Policy topic, question, or rule ID."),
    }),
  },
);

export const getPolicyRuleTool = tool(
  async ({ ruleId }) => JSON.stringify(await getPolicyRule(ruleId)),
  {
    name: "get_policy_rule",
    description:
      "Retrieve one exact policy rule by its ID, such as DEF-04. Use this when search results or the question refer to a specific rule.",
    schema: z.object({
      ruleId: z.string().min(2).describe("Exact policy rule ID."),
    }),
  },
);
