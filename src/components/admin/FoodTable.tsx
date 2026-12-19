import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search, Plus, Edit, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { api, errorMessage, formatKs } from "@/lib/api";
import { Empty, LoadError, Loading } from "@/components/QueryState";
import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { FoodImage } from "@/components/movies/FoodComboCard";

export const FoodTable = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");

  const query = useQuery({ queryKey: ["food", "all"], queryFn: () => api.food.list(true) });

  const remove = useMutation({
    mutationFn: (id: number) => api.food.remove(id),
    onSuccess: () => {
      toast({ title: "Food item deleted" });
      queryClient.invalidateQueries({ queryKey: ["food"] });
    },
    onError: (e) => toast({
      title: "Couldn't delete",
      description: errorMessage(e).includes("conflicts")
        ? "It's part of existing bookings. Edit it and untick Available instead." : errorMessage(e),
      variant: "destructive",
    }),
  });

  const filtered = (query.data ?? []).filter((i) =>
    `${i.name} ${i.category}`.toLowerCase().includes(searchTerm.toLowerCase()));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">Food & Beverages</h1>
        <Button className="bg-gradient-accent hover:shadow-glow transition-all duration-300" onClick={() => navigate("/add-food")}>
          <Plus className="w-4 h-4 mr-2" />
          New Food Item
        </Button>
      </div>

      <Card className="glass-card p-4">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
          <Input
            aria-label="Search food items"
            placeholder="Search Food Items..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 bg-secondary/50 border-border/50"
          />
        </div>
      </Card>

      <Card className="glass-card">
        {query.isLoading ? <Loading /> :
          query.isError ? <LoadError error={query.error} onRetry={() => query.refetch()} /> :
          filtered.length === 0 ? <Empty text="No food items found." /> : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border/50">
                    <th className="text-left p-4 text-muted-foreground font-medium">Name</th>
                    <th className="text-left p-4 text-muted-foreground font-medium">Price</th>
                    <th className="text-left p-4 text-muted-foreground font-medium">Category</th>
                    <th className="text-left p-4 text-muted-foreground font-medium">Description</th>
                    <th className="text-left p-4 text-muted-foreground font-medium">Status</th>
                    <th className="text-left p-4 text-muted-foreground font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => (
                    <tr key={item.id} className="border-b border-border/30 hover:bg-secondary/30 transition-colors">
                      <td className="p-4">
                        <div className="flex items-center space-x-3">
                          <div className="w-12 h-12 rounded-lg overflow-hidden text-2xl [&_div]:text-2xl"><FoodImage item={item} /></div>
                          <span className="font-medium text-foreground">{item.name}</span>
                        </div>
                      </td>
                      <td className="p-4 text-foreground font-medium">{formatKs(item.price)}</td>
                      <td className="p-4 text-muted-foreground">{item.category}</td>
                      <td className="p-4 text-muted-foreground">{item.description}</td>
                      <td className="p-4">
                        <Badge className={item.available ? "bg-green-500/20 text-green-400 border border-green-500/30" : "bg-gray-500/20 text-gray-400 border border-gray-500/30"}>
                          {item.available ? "Available" : "Hidden"}
                        </Badge>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center space-x-2">
                          <Button variant="ghost" size="icon" aria-label={`Edit ${item.name}`} className="text-muted-foreground hover:text-foreground" onClick={() => navigate(`/edit-food/${item.id}`)}>
                            <Edit className="w-4 h-4" />
                          </Button>
                          <ConfirmButton
                            title={`Delete ${item.name}?`}
                            description="This permanently removes the item from the menu."
                            confirmLabel="Delete"
                            onConfirm={() => remove.mutate(item.id)}
                            trigger={
                              <Button variant="ghost" size="icon" aria-label={`Delete ${item.name}`} className="text-muted-foreground hover:text-destructive">
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            }
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </Card>
    </div>
  );
};
