import { AdminFormPage } from "@/components/admin/AdminFormPage";
import { ShowtimeForm } from "@/components/admin/ShowtimeForm";

export const AddShowtimePage = () => (
  <AdminFormPage title="Add New Showtime" backTo="showtimes">
    <ShowtimeForm />
  </AdminFormPage>
);
