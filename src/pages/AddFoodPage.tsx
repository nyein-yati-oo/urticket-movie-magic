import { AdminFormPage } from "@/components/admin/AdminFormPage";
import { FoodForm } from "@/components/admin/FoodForm";

export const AddFoodPage = () => (
  <AdminFormPage title="Add New Food Item" backTo="food">
    <FoodForm />
  </AdminFormPage>
);
