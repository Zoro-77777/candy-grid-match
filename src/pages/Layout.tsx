import { Link, Outlet } from "react-router-dom";

import { Sprite } from "../game/Sprite";
import { drawLogoIcon } from "../game/gems";
import { MiniFooter } from "../minipay/MiniFooter";
import { MINI_APP } from "../minipay/app";

/** Every page sits inside this: the app's own name at the top, the page, then MiniPay's footer. */
export function Layout() {
  return (
    <div className="min-h-screen bg-muted text-foreground">
      <header className="mx-auto flex w-full max-w-md items-center justify-between gap-2 px-3 pt-3">
        <Link to="/" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold tracking-tight">
          <Sprite draw={drawLogoIcon(28)} width={28} height={28} />
          {MINI_APP.name}
        </Link>
      </header>
      <Outlet />
      <MiniFooter />
    </div>
  );
}
