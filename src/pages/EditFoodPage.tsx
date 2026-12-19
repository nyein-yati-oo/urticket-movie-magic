import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AdminFormPage } from "@/components/admin/AdminFormPage";
import { FoodForm } from "@/components/admin/FoodForm";
import { LoadError, Loading } from "@/components/QueryState";
import { api } from "@/lib/api";

export const EditFoodPage = () => {
  const { id } = useParams();
  const query = useQuery({ queryKey: ["food", "item", id], queryFn: () => api.food.get(id!), enabled: !!id });
  return (
    <AdminFormPage title="Edit Food Item" backTo="food">
      {query.isLoading ? <Loading /> :
        query.isError || !query.data ? <LoadError error={query.error} onRetry={() => query.refetch()} /> :
        <FoodForm item={query.data} />}
    </AdminFormPage>
  );
};
