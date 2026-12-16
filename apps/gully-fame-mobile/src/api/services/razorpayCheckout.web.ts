// Web version of razorpayCheckout.ts: loads Razorpay's web checkout script and wraps it in the
// same promise API as react-native-razorpay (resolves with the payment ids, rejects with
// { code, description }; code 0 when the user closes the window, as the native SDK does).
// Only used when COIN_PURCHASE_ENABLED is on (off today).

const SCRIPT_URL = "https://checkout.razorpay.com/v1/checkout.js";
let scriptPromise: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if ((window as any).Razorpay) return Promise.resolve();
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      reject({ code: 1, description: "Could not load the payment page. Please check your connection." });
    };
    document.body.appendChild(script);
  });
  return scriptPromise;
}

const RazorpayCheckout = {
  async open(options: Record<string, unknown>): Promise<Record<string, unknown>> {
    await loadScript();
    return new Promise((resolve, reject) => {
      const checkout = new (window as any).Razorpay({
        ...options,
        handler: (response: Record<string, unknown>) => resolve(response),
        modal: { ondismiss: () => reject({ code: 0, description: "Payment cancelled" }) },
      });
      checkout.on("payment.failed", (response: any) =>
        reject({ code: 1, description: response?.error?.description || "Payment failed" })
      );
      checkout.open();
    });
  },
};

export default RazorpayCheckout;
