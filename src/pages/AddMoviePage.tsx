import { AdminFormPage } from "@/components/admin/AdminFormPage";
import { MovieForm } from "@/components/admin/MovieForm";

export const AddMoviePage = () => (
  <AdminFormPage title="Add New Movie" backTo="movies">
    <MovieForm />
  </AdminFormPage>
);
