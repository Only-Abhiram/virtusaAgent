export const bankingAPI = {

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
  
    async getPaymentDetails(customerId: string) {
      return {
        customerId,
        emiAmount: 12500,
        nextEMIDate: "2026-12-10",
        lastPaymentStatus: "Successful",
        pendingAmount: 0
      };
    },
  
    async checkEligibility(customerId: string) {
      return {
        customerId,
        eligible: true,
        eligibleFor: ["Tenure Extension", "Interest Rate Review"],
        message: "Customer meets basic eligibility criteria."
      };
    }
  
  };