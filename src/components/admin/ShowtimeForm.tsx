import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { api, errorMessage, type Showtime } from "@/lib/api";
import { Field } from "@/components/admin/AdminFormPage";

/** Shared by Add Showtime and Edit Showtime. Pass `showtime` to edit. */
export const ShowtimeForm = ({ showtime }: { showtime?: Showtime }) => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const movies = useQuery({ queryKey: ["movies", "all"], queryFn: () => api.movies.list() });
  const theaters = useQuery({ queryKey: ["theaters"], queryFn: api.theaters.list });

  const [data, setData] = useState({ movieId: "", theaterId: "", date: "", time: "", format: "2D" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (showtime) setData({
      movieId: String(showtime.movieId),
      theaterId: String(showtime.theaterId),
      date: showtime.startsAt.slice(0, 10),
      time: showtime.startsAt.slice(11, 16),
      format: showtime.format,
    });
  }, [showtime]);

  const theater = theaters.data?.find((t) => String(t.id) === data.theaterId);
  const formats = theater && theater.facilities.length ? theater.facilities : ["2D", "3D", "IMAX", "4DX"];
  const movieOptions = (movies.data ?? []).filter((m) => m.status !== "ENDED" || String(m.id) === data.movieId);
  const theaterOptions = (theaters.data ?? []).filter((t) => t.status === "ACTIVE" || String(t.id) === data.theaterId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!data.movieId || !data.theaterId) {
      setError("Please choose a movie and a theater");
      return;
    }
    const body = {
      movieId: Number(data.movieId),
      theaterId: Number(data.theaterId),
      startsAt: `${data.date}T${data.time}:00`,
      format: formats.includes(data.format) ? data.format : formats[0],
    };
    setSaving(true);
    try {
      if (showtime) await api.showtimes.update(showtime.id, body);
      else await api.showtimes.create(body);
      queryClient.invalidateQueries({ queryKey: ["showtimes"] });
      toast({ title: showtime ? "Showtime updated" : "Showtime added" });
      navigate("/admin?tab=showtimes");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Field label="Movie" htmlFor="movie" required>
          <Select value={data.movieId} onValueChange={(v) => setData({ ...data, movieId: v })}>
            <SelectTrigger id="movie"><SelectValue placeholder={movies.isLoading ? "Loading…" : "Select movie"} /></SelectTrigger>
            <SelectContent>
              {movieOptions.map((m) => <SelectItem key={m.id} value={String(m.id)}>{m.title} ({m.durationMinutes} min)</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Theater" htmlFor="theater" required>
          <Select value={data.theaterId} onValueChange={(v) => setData({ ...data, theaterId: v })}>
            <SelectTrigger id="theater"><SelectValue placeholder={theaters.isLoading ? "Loading…" : "Select theater"} /></SelectTrigger>
            <SelectContent>
              {theaterOptions.map((t) => <SelectItem key={t.id} value={String(t.id)}>{t.name} · {t.location}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Date" htmlFor="date" required>
          <Input id="date" type="date" value={data.date} onChange={(e) => setData({ ...data, date: e.target.value })} required />
        </Field>
        <Field label="Start time" htmlFor="time" required>
          <Input id="time" type="time" value={data.time} onChange={(e) => setData({ ...data, time: e.target.value })} required />
        </Field>
        <Field label="Format" htmlFor="format" hint={theater ? `${theater.name} supports: ${formats.join(", ")}` : undefined}>
          <Select value={data.format} onValueChange={(v) => setData({ ...data, format: v })}>
            <SelectTrigger id="format"><SelectValue /></SelectTrigger>
            <SelectContent>{formats.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
      </div>
      <p className="text-xs text-muted-foreground">
        The theater is blocked for the movie's length plus 15 minutes for cleaning. Overlapping showtimes are refused.
      </p>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <div className="flex justify-end space-x-4 pt-4">
        <Button type="button" variant="outline" onClick={() => navigate("/admin?tab=showtimes")}>Cancel</Button>
        <Button type="submit" disabled={saving} className="bg-gradient-accent text-background">
          {saving ? "Saving…" : showtime ? "Save Changes" : "Add Showtime"}
        </Button>
      </div>
    </form>
  );
};
