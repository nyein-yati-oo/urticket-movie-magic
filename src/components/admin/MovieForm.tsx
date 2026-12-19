import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { api, errorMessage, type Movie, type MovieInput, type MovieStatus } from "@/lib/api";
import { Field } from "@/components/admin/AdminFormPage";

const GENRES = ["Action", "Adventure", "Animation", "Comedy", "Crime", "Drama", "Family", "Fantasy", "Horror", "Romance", "Sci-Fi", "Thriller"];
const LANGUAGES = ["English", "Myanmar", "Korean", "Japanese", "Chinese", "Thai", "Hindi"];

const empty = {
  title: "", durationMinutes: "", genre: "", rating: "", description: "", releaseDate: "",
  director: "", cast: "", trailerUrl: "", posterUrl: "", language: "English", status: "NOW_SHOWING" as MovieStatus,
};

/** Shared by Add Movie and Edit Movie. Pass `movie` to edit. */
export const MovieForm = ({ movie }: { movie?: Movie }) => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [data, setData] = useState(empty);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!movie) return;
    setData({
      title: movie.title,
      durationMinutes: String(movie.durationMinutes),
      genre: movie.genre ?? "",
      rating: movie.rating == null ? "" : String(movie.rating),
      description: movie.description ?? "",
      releaseDate: movie.releaseDate ?? "",
      director: movie.director ?? "",
      cast: movie.cast ?? "",
      trailerUrl: movie.trailerUrl ?? "",
      posterUrl: movie.posterUrl ?? "",
      language: movie.language,
      status: movie.status,
    });
  }, [movie]);

  const set = (field: keyof typeof empty, value: string) => setData((d) => ({ ...d, [field]: value }));
  const orNull = (s: string) => (s.trim() ? s.trim() : null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const body: MovieInput = {
      title: data.title.trim(),
      durationMinutes: Number(data.durationMinutes),
      genre: orNull(data.genre),
      rating: data.rating === "" ? null : Number(data.rating),
      description: orNull(data.description),
      releaseDate: orNull(data.releaseDate),
      director: orNull(data.director),
      cast: orNull(data.cast),
      trailerUrl: orNull(data.trailerUrl),
      posterUrl: orNull(data.posterUrl),
      language: data.language,
      status: data.status,
    };
    setSaving(true);
    try {
      if (movie) await api.movies.update(movie.id, body);
      else await api.movies.create(body);
      queryClient.invalidateQueries({ queryKey: ["movies"] });
      queryClient.invalidateQueries({ queryKey: ["movie"] });
      toast({ title: movie ? "Movie updated" : "Movie added", description: body.title });
      navigate("/admin?tab=movies");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const genreOptions = data.genre && !GENRES.includes(data.genre) ? [data.genre, ...GENRES] : GENRES;
  const languageOptions = LANGUAGES.includes(data.language) ? LANGUAGES : [data.language, ...LANGUAGES];

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Field label="Movie Title" htmlFor="title" required>
          <Input id="title" value={data.title} onChange={(e) => set("title", e.target.value)} maxLength={200} required />
        </Field>
        <Field label="Duration (minutes)" htmlFor="duration" required>
          <Input id="duration" type="number" min={1} max={600} value={data.durationMinutes} onChange={(e) => set("durationMinutes", e.target.value)} placeholder="e.g. 134" required />
        </Field>
        <Field label="Genre" htmlFor="genre">
          <Select value={data.genre} onValueChange={(v) => set("genre", v)}>
            <SelectTrigger id="genre"><SelectValue placeholder="Select genre" /></SelectTrigger>
            <SelectContent>{genreOptions.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field label="Rating (0–5)" htmlFor="rating">
          <Input id="rating" type="number" min={0} max={5} step={0.1} value={data.rating} onChange={(e) => set("rating", e.target.value)} placeholder="e.g. 4.5" />
        </Field>
        <Field label="Release Date" htmlFor="releaseDate">
          <Input id="releaseDate" type="date" value={data.releaseDate} onChange={(e) => set("releaseDate", e.target.value)} />
        </Field>
        <Field label="Language" htmlFor="language">
          <Select value={data.language} onValueChange={(v) => set("language", v)}>
            <SelectTrigger id="language"><SelectValue /></SelectTrigger>
            <SelectContent>{languageOptions.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field label="Director" htmlFor="director">
          <Input id="director" value={data.director} onChange={(e) => set("director", e.target.value)} maxLength={200} />
        </Field>
        <Field label="Status" htmlFor="status" required>
          <Select value={data.status} onValueChange={(v) => set("status", v)}>
            <SelectTrigger id="status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="NOW_SHOWING">Now Showing</SelectItem>
              <SelectItem value="COMING_SOON">Coming Soon</SelectItem>
              <SelectItem value="ENDED">No Longer Showing</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </div>

      <Field label="Cast" htmlFor="cast" hint="Comma separated">
        <Input id="cast" value={data.cast} onChange={(e) => set("cast", e.target.value)} />
      </Field>
      <Field label="Trailer URL" htmlFor="trailerUrl">
        <Input id="trailerUrl" type="url" value={data.trailerUrl} onChange={(e) => set("trailerUrl", e.target.value)} placeholder="https://youtube.com/watch?v=..." maxLength={500} />
      </Field>
      <Field label="Poster image URL" htmlFor="posterUrl" hint="Link to an image online. Leave empty to show an emoji instead.">
        <Input id="posterUrl" type="url" value={data.posterUrl} onChange={(e) => set("posterUrl", e.target.value)} placeholder="https://..." maxLength={500} />
      </Field>
      <Field label="Description" htmlFor="description">
        <Textarea id="description" value={data.description} onChange={(e) => set("description", e.target.value)} rows={4} />
      </Field>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <div className="flex justify-end space-x-4 pt-4">
        <Button type="button" variant="outline" onClick={() => navigate("/admin?tab=movies")}>Cancel</Button>
        <Button type="submit" disabled={saving} className="bg-gradient-accent text-background">
          {saving ? "Saving…" : movie ? "Save Changes" : "Add Movie"}
        </Button>
      </div>
    </form>
  );
};
