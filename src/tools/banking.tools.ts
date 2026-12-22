export const bankingAPI = {
    /** Return the sample loan details for a customer. */
    async getLoanDetails(customerId: string) {
      return {
        customerId,
        loanId: "L101",
        loanType: "Home Loan",
        principalAmount: 600000,
        outstandingAmount: 450000,
        interestRate: 8.5,
        tenure: 120,
        status: "Active"
      };
    },
  
    /** Return the sample payment schedule for a customer. */
    async getPaymentDetails(customerId: string) {
      return {
        customerId,
        emiAmount: 12500,
        nextEMIDate: "2026-12-10",
        lastPaymentStatus: "Successful",
        pendingAmount: 0
      };
    },
  
    /** Return the sample eligibility decision for a customer. */
    async checkEligibility(customerId: string) {
      return {
        customerId,
        eligible: true,
        eligibleFor: ["Tenure Extension", "Interest Rate Review"],
        message: "Customer meets basic eligibility criteria."
      };
    }
  
  };