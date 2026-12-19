import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AdminFormPage } from "@/components/admin/AdminFormPage";
import { MovieForm } from "@/components/admin/MovieForm";
import { LoadError, Loading } from "@/components/QueryState";
import { api } from "@/lib/api";

export const EditMoviePage = () => {
  const { id } = useParams();
  const query = useQuery({ queryKey: ["movie", id], queryFn: () => api.movies.get(id!), enabled: !!id });
  return (
    <AdminFormPage title="Edit Movie" backTo="movies">
      {query.isLoading ? <Loading /> :
        query.isError || !query.data ? <LoadError error={query.error} onRetry={() => query.refetch()} /> :
        <MovieForm movie={query.data} />}
    </AdminFormPage>
  );
};
