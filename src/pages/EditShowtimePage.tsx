import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AdminFormPage } from "@/components/admin/AdminFormPage";
import { ShowtimeForm } from "@/components/admin/ShowtimeForm";
import { LoadError, Loading } from "@/components/QueryState";
import { api } from "@/lib/api";

export const EditShowtimePage = () => {
  const { id } = useParams();
  const query = useQuery({ queryKey: ["showtime", id], queryFn: () => api.showtimes.get(id!), enabled: !!id });
  return (
    <AdminFormPage title="Edit Showtime" backTo="showtimes">
      {query.isLoading ? <Loading /> :
        query.isError || !query.data ? <LoadError error={query.error} onRetry={() => query.refetch()} /> :
        <ShowtimeForm showtime={query.data} />}
    </AdminFormPage>
  );
};
