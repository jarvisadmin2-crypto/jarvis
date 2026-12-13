import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, HashRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import AuthPage from "./pages/auth/AuthPage";
import OwnerDashboard from "./pages/admin/OwnerDashboard";
import VoicePicker from "@/components/VoicePicker";

// Packaged desktop builds (Electron/Tauri) load from file:// or a custom
// protocol where BrowserRouter history paths don't resolve — use hash
// routing there. The web deployment keeps clean URLs.
const isPackagedDesktop =
  window.location.protocol === "file:" ||
  (window as unknown as { jarvisDesktop?: { isElectron?: boolean } }).jarvisDesktop?.isElectron === true;
const Router = isPackagedDesktop ? HashRouter : BrowserRouter;

const queryClient = new QueryClient();
const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider><Toaster /><Sonner /><Router><Routes>
      <Route path="/" element={<Index />} />
      <Route path="/auth/:path" element={<AuthPage />} />
      <Route path="/auth/verify-email" element={<AuthPage />} />
      <Route path="/admin/security" element={<OwnerDashboard />} />
      <Route path="*" element={<NotFound />} />
    </Routes><VoicePicker /></Router></TooltipProvider>
  </QueryClientProvider>
);
export default App;
