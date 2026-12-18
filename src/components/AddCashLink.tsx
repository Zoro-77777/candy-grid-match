import { ADD_CASH_URL, inMiniPay } from "../minipay/minipay";

/**
 * MiniPay's own "Add cash" screen, as a plain link. Shown wherever a payment or a network fee
 * can't go through because the wallet is short (never inside a new tab: MiniPay has none).
 * Renders nothing outside MiniPay, where cash is added in the wallet itself.
 */
export function AddCashLink({ className = "", label = "Add cash" }: { className?: string; label?: string }) {
  if (!inMiniPay()) return null;
  return (
    <a
      href={ADD_CASH_URL}
      className={"inline-flex min-h-11 items-center justify-center rounded-lg bg-accent px-4 text-sm font-semibold text-accent-foreground " + className}
    >
      {label}
    </a>
  );
}

/** True when an error means the wallet hasn't got cents enough for the network fee. */
export function tooLowToPay(message: string | null | undefined): boolean {
  return /add cash|network fee|insufficient|exceeds balance|not enough money/i.test(String(message ?? ""));
}
