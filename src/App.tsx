import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import { AddMoviePage } from "./pages/AddMoviePage";
import { AddFoodPage } from "./pages/AddFoodPage";
import { AddShowtimePage } from "./pages/AddShowtimePage";
import { TheaterSeatPricingPage } from "./pages/TheaterSeatPricingPage";
import { AdminDashboard } from "./pages/AdminDashboard";
import { EditMoviePage } from "./pages/EditMoviePage";
import { EditFoodPage } from "./pages/EditFoodPage";
import { EditShowtimePage } from "./pages/EditShowtimePage";
import { AddAdminPage } from "./pages/AddAdminPage";
import { EditProfilePage } from "./pages/EditProfilePage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { BankPayPage } from "./pages/BankPayPage";
import { BankAccountPage } from "./pages/BankAccountPage";
import { TicketResultPage } from "./pages/TicketResultPage";
import { AuthProvider } from "./hooks/use-auth";
import { RequireAdmin } from "./components/auth/RequireAdmin";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/admin" element={<RequireAdmin><AdminDashboard /></RequireAdmin>} />
          <Route path="/add-movie" element={<RequireAdmin><AddMoviePage /></RequireAdmin>} />
          <Route path="/add-food" element={<RequireAdmin><AddFoodPage /></RequireAdmin>} />
          <Route path="/add-showtime" element={<RequireAdmin><AddShowtimePage /></RequireAdmin>} />
          <Route path="/admin/theater/:theaterId/pricing" element={<RequireAdmin><TheaterSeatPricingPage /></RequireAdmin>} />
          <Route path="/edit-movie/:id" element={<RequireAdmin><EditMoviePage /></RequireAdmin>} />
          <Route path="/edit-food/:id" element={<RequireAdmin><EditFoodPage /></RequireAdmin>} />
          <Route path="/edit-showtime/:id" element={<RequireAdmin><EditShowtimePage /></RequireAdmin>} />
          <Route path="/add-admin" element={<RequireAdmin><AddAdminPage /></RequireAdmin>} />
          <Route path="/edit-profile" element={<EditProfilePage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/bank" element={<BankAccountPage />} />
          <Route path="/bank/pay/:reference" element={<BankPayPage />} />
          <Route path="/tickets/:code" element={<TicketResultPage />} />
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
