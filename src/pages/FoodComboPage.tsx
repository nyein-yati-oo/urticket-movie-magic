import { useQuery } from "@tanstack/react-query";
import { FoodComboCard } from "@/components/movies/FoodComboCard";
import { api } from "@/lib/api";
import { Empty, LoadError, Loading } from "@/components/QueryState";

/** The snack menu. Food is ordered together with tickets on the booking page. */
export const FoodComboPage = () => {
  const query = useQuery({ queryKey: ["food"], queryFn: () => api.food.list() });
  const items = query.data ?? [];
  const categories = [...new Set(items.map((i) => i.category))];

  return (
    <div className="min-h-screen bg-gradient-cinema">
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-6xl mx-auto">
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-white">Food & Beverage</h1>
            <p className="text-muted-foreground mt-2">
              Add any of these to your order when you book tickets, and pick them up at the counter.
            </p>
          </div>

          {query.isLoading ? <Loading /> :
            query.isError ? <LoadError error={query.error} onRetry={() => query.refetch()} /> :
            items.length === 0 ? <Empty text="The menu is empty right now." /> : (
              <div className="space-y-10">
                {categories.map((cat) => (
                  <section key={cat}>
                    <h2 className="text-2xl font-bold text-white mb-4">{cat}</h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {items.filter((i) => i.category === cat).map((item) => (
                        <FoodComboCard key={item.id} combo={item} />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
        </div>
      </div>
    </div>
  );
};
