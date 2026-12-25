/**
 * Prizes are paid into the winner's wallet as coins, one for one, so they are always shown as
 * coins and never as rupees.
 */
const unit = (n: number) => (n === 1 ? "coin" : "coins");

/** Full amount: 5000 -> "5,000 coins". */
export const formatCoins = (n?: number | null) => {
    const value = Number(n) || 0;
    return `${value.toLocaleString("en-IN")} ${unit(value)}`;
};

/** Short amount for badges: 5000 -> "5,000 coins", 150000 -> "1.5L coins", 20000000 -> "2Cr coins". */
export function convertToFormattedPrize(prize: string | number | undefined) {
    // To prevent conflicts from what type of data the API sends. The intended data type should be number.
    if (typeof prize !== "number") {
        return prize;
    }
    if (prize < 100000) return formatCoins(prize);
    if (prize < 10000000) return `${Number((prize / 100000).toFixed(2))}L coins`;
    return `${Number((prize / 10000000).toFixed(2))}Cr coins`;
}
