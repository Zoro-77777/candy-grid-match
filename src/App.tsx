import { HashRouter, Route, Routes } from "react-router-dom";

import { Layout } from "./pages/Layout";
import Game from "./pages/Game";
import { NotFound } from "./pages/NotFound";
import { INFO_ROUTES, InfoPage } from "./minipay/InfoPages";

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Game />} />
          {INFO_ROUTES.map((r) => (
            <Route key={r.path} path={r.path} element={<InfoPage kind={r.kind} />} />
          ))}
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
