import { type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Card } from "@/components/ui/card";

/** Page shell for admin add/edit forms. `backTo` is the admin tab to return to. */
export const AdminFormPage = ({ title, backTo, children }: { title: string; backTo: string; children: ReactNode }) => {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-gradient-primary">
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <div className="flex items-center mb-6">
          <button type="button" aria-label="Back" onClick={() => navigate(`/admin?tab=${backTo}`)} className="mr-4">
            <ArrowLeft className="w-6 h-6 text-foreground" />
          </button>
          <h1 className="text-2xl font-bold text-foreground">{title}</h1>
        </div>
        <Card className="p-6 bg-card/50 border-border/50">{children}</Card>
      </div>
    </div>
  );
};

export const Field = ({ label, htmlFor, required, children, hint }: {
  label: string; htmlFor: string; required?: boolean; children: ReactNode; hint?: string;
}) => (
  <div>
    <label htmlFor={htmlFor} className="block text-sm font-medium text-foreground mb-2">
      {label}{required && " *"}
    </label>
    {children}
    {hint && <p className="text-xs text-muted-foreground mt-1">{hint}</p>}
  </div>
);
