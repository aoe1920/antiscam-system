const LONG_NUMBER = /(?<!\d)\+?\d(?:[\s.-]?\d){7,}(?!\d)/g;
const AMOUNT = /^[1-9]\d{0,2}(?:\.\d{3}){1,3}$/;
const DATE = /^[0-3]?\d([.-])[01]?\d\1(?:19|20)\d{2}$/;

/** Hides phone and account numbers in a pasted message before it is kept. Same rule as the server. */
export function hideNumbers(text: string): string {
  return text.replace(LONG_NUMBER, (number) =>
    DATE.test(number) || (AMOUNT.test(number) && number.endsWith("000")) ? number : `***${number.replace(/\D/g, "").slice(-3)}`,
  );
}
