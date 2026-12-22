// How the money from one campus order would be split. ILLUSTRATIVE figures: payments are demo only,
// so these are numbers on screen, not real transfers.
//
// Example, ₹100 of food:
//   student pays   ₹100 food + ₹3 platform fee = ₹103
//   Swiggy keeps   ₹3 platform fee + ₹7 commission (7%)  = ₹10
//   organiser gets ₹3 (3%: the fest committee's share)
//   stall gets     ₹90 (the rest)
export const FEES = {
  platformFee: 3,          // flat, per order, paid by the student
  swiggyCommissionPct: 7,  // % of the food total
  organiserSharePct: 3,    // % of the food total
};

export function splitFor(foodTotal) {
  const swiggy_commission = Math.round((foodTotal * FEES.swiggyCommissionPct) / 100);
  const organiser_share = Math.round((foodTotal * FEES.organiserSharePct) / 100);
  return {
    platform_fee: FEES.platformFee,
    swiggy_commission,
    organiser_share,
    vendor_payout: foodTotal - swiggy_commission - organiser_share,
  };
}

// The numbers the student sees before paying
export const publicFees = () => ({
  platform_fee: FEES.platformFee,
  swiggy_commission_pct: FEES.swiggyCommissionPct,
  organiser_share_pct: FEES.organiserSharePct,
});
