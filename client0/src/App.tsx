import { Routes, Route, Navigate } from "react-router-dom";
import { I18nProvider } from "./lib/i18n";
import AuthBootstrap from "./components/AuthBootstrap";
import { ThemeProvider } from "./legacy/lib/theme"; // ← ДОБАВИТЬ

import BaseToolsHome from "./pages/BaseToolsHome";
import ToolListing from "./pages/ToolListing";
import Messages from "./pages/Messages";
import ToolsMy from "./pages/ToolsMy";
import ToolsNew from "./pages/ToolsNew";
import ToolsEdit from "./pages/ToolsEdit";
import Login from "./pages/Login";
import Register from "./pages/Register";
import NotFound from "./pages/NotFound";

import { flags } from "./lib/featureFlags";
import { LegacyRoutes } from "./legacy/LegacyAppRoutes";

export default function App() {
  return (
    <ThemeProvider> {/* ← ОБЕРНИ ВСЁ */}
      <AuthBootstrap>
        <I18nProvider>
          {flags.legacy ? (
            <LegacyRoutes />
          ) : (
            <Routes>
              <Route path="tools" element={<BaseToolsHome />} />
              <Route path="tools/my" element={<ToolsMy />} />
              <Route path="tools/new" element={<ToolsNew />} />
              <Route path="tools/:id/edit" element={<ToolsEdit />} />
              <Route path="tools/:id" element={<ToolListing />} />

              <Route path="messages" element={<Messages />} />
              <Route path="messages/:chatId" element={<Messages />} />

              <Route path="login" element={<Login />} />
              <Route path="register" element={<Register />} />

              <Route path="/" element={<Navigate to="/tools" replace />} />
              <Route path="*" element={<Navigate to="/tools" replace />} />

              <Route path="404" element={<NotFound />} />
            </Routes>
          )}
        </I18nProvider>
      </AuthBootstrap>
    </ThemeProvider>
  );
}