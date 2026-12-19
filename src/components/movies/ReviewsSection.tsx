import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Star, Trash2, BadgeCheck } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { api, errorMessage, formatDate } from "@/lib/api";
import { ConfirmButton } from "@/components/admin/ConfirmButton";

const Stars = ({ value, size = "w-4 h-4" }: { value: number; size?: string }) => (
  <span className="inline-flex" aria-label={`${value} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <Star key={n} aria-hidden className={`${size} ${n <= Math.round(value) ? "text-yellow-400 fill-current" : "text-gray-600"}`} />
    ))}
  </span>
);

/** Star picker: radio buttons, so it works with the keyboard and screen readers. */
const StarInput = ({ value, onChange }: { value: number; onChange: (n: number) => void }) => (
  <fieldset className="flex gap-1">
    <legend className="sr-only">Your rating</legend>
    {[1, 2, 3, 4, 5].map((n) => (
      <label key={n} className="cursor-pointer">
        <input type="radio" name="rating" value={n} checked={value === n} onChange={() => onChange(n)} className="sr-only peer" />
        <Star aria-hidden className={`w-8 h-8 peer-focus-visible:ring-2 peer-focus-visible:ring-primary rounded ${n <= value ? "text-yellow-400 fill-current" : "text-gray-500"}`} />
        <span className="sr-only">{n} star{n > 1 ? "s" : ""}</span>
      </label>
    ))}
  </fieldset>
);

export const ReviewsSection = ({ movieId }: { movieId: number }) => {
  const { isAuthenticated, isAdmin, user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ["reviews", movieId], queryFn: () => api.reviews.list(movieId) });
  const mine = useQuery({ queryKey: ["reviews", movieId, "me", user?.id], queryFn: () => api.reviews.mine(movieId), enabled: isAuthenticated });

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const r = mine.data?.myReview;
    setRating(r?.rating ?? 0);
    setComment(r?.comment ?? "");
  }, [mine.data]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["reviews", movieId] });
    queryClient.invalidateQueries({ queryKey: ["movie", String(movieId)] });
    queryClient.invalidateQueries({ queryKey: ["movies"] });
  };

  const save = useMutation({
    mutationFn: () => api.reviews.save(movieId, rating, comment),
    onSuccess: () => { toast({ title: "Thanks for your review!" }); setEditing(false); refresh(); },
    onError: (e) => toast({ title: "Couldn't save review", description: errorMessage(e), variant: "destructive" }),
  });
  const removeMine = useMutation({
    mutationFn: () => api.reviews.removeMine(movieId),
    onSuccess: () => { toast({ title: "Review deleted" }); refresh(); },
  });
  const adminRemove = useMutation({
    mutationFn: (id: number) => api.reviews.adminRemove(id),
    onSuccess: () => { toast({ title: "Review removed" }); refresh(); },
  });

  const myReview = mine.data?.myReview;
  const showForm = isAuthenticated && mine.data?.canReview && (!myReview || editing);

  return (
    <section className="space-y-4" aria-labelledby="reviews-heading">
      <div className="flex items-center gap-3 flex-wrap">
        <h3 id="reviews-heading" className="text-xl font-semibold text-white">Audience reviews</h3>
        {list.data && list.data.count > 0 && (
          <span className="flex items-center gap-2 text-muted-foreground">
            <Stars value={Number(list.data.average)} />
            <span className="text-white font-semibold">{Number(list.data.average).toFixed(1)}</span>
            <span>({list.data.count} review{list.data.count > 1 ? "s" : ""})</span>
          </span>
        )}
      </div>
      <p className="text-xs text-muted-foreground flex items-center gap-1">
        <BadgeCheck className="w-3.5 h-3.5" /> Only people who watched this movie with UrTicket can review it.
      </p>

      {showForm && (
        <Card className="bg-card/50 border-border/50 p-4">
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (rating) save.mutate(); }}>
            <p className="text-sm text-white">{myReview ? "Edit your review" : "You watched this. What did you think?"}</p>
            <StarInput value={rating} onChange={setRating} />
            <label htmlFor="review-comment" className="sr-only">Comment</label>
            <Textarea id="review-comment" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000}
              placeholder="Optional: tell others what you liked or didn't (max 1000 characters)" rows={3} />
            <div className="flex gap-2">
              <Button type="submit" disabled={!rating || save.isPending} className="bg-gradient-accent">
                {save.isPending ? "Saving…" : "Post review"}
              </Button>
              {editing && <Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}
            </div>
          </form>
        </Card>
      )}
      {isAuthenticated && mine.data && !mine.data.canReview && !myReview && (
        <p className="text-sm text-muted-foreground">You can review this movie after you've watched it.</p>
      )}

      {list.isLoading ? <p className="text-muted-foreground">Loading reviews…</p> :
        list.data && list.data.count === 0 ? <p className="text-muted-foreground">No reviews yet.</p> : (
          <ul className="space-y-3">
            {list.data?.reviews.map((r) => {
              const own = r.authorId === user?.id;
              return (
                <li key={r.id}>
                  <Card className="bg-card/50 border-border/50 p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-white">{r.authorName}{own ? " (you)" : ""}</span>
                          <Stars value={r.rating} />
                          <span className="text-xs text-muted-foreground">{formatDate(r.updatedAt)}</span>
                        </div>
                        {r.comment && <p className="text-sm text-muted-foreground mt-2 whitespace-pre-line">{r.comment}</p>}
                      </div>
                      <div className="flex gap-1 shrink-0">
                        {own && !editing && <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>Edit</Button>}
                        {own && (
                          <ConfirmButton title="Delete your review?" description="This can't be undone." confirmLabel="Delete"
                            onConfirm={() => removeMine.mutate()}
                            trigger={<Button variant="ghost" size="icon" aria-label="Delete your review"><Trash2 className="w-4 h-4" /></Button>} />
                        )}
                        {isAdmin && !own && (
                          <ConfirmButton title={`Remove ${r.authorName}'s review?`} description="Use this for spam or abuse. This can't be undone." confirmLabel="Remove"
                            onConfirm={() => adminRemove.mutate(r.id)}
                            trigger={<Button variant="ghost" size="icon" aria-label={`Remove review by ${r.authorName}`} className="hover:text-destructive"><Trash2 className="w-4 h-4" /></Button>} />
                        )}
                      </div>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
    </section>
  );
};
