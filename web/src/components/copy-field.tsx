import { CheckIcon, CopyIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Une valeur en lecture seule (lien, code), avec un bouton pour la copier et des actions en plus. */
export function CopyField({ id, label, value, cache = false, children }: { id: string; label: string; value: string; cache?: boolean; children?: ReactNode }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="text-doux">
        {label}
      </Label>
      <div className="flex flex-wrap gap-2">
        {/* Le type « password » cache la valeur à l'écran, sans empêcher de la copier. */}
        <Input
          id={id}
          readOnly
          type={cache ? "password" : "text"}
          autoComplete="off"
          value={value}
          className="chiffre min-w-48 flex-1 text-sm"
          onFocus={(e) => e.target.select()}
        />
        <Button variant="outline" className={cn(copied && "bg-vert text-black hover:bg-vert")} onClick={() => void copy()}>
          {copied ? <CheckIcon /> : <CopyIcon />}
          {copied ? "Copié" : "Copier"}
        </Button>
        {children}
      </div>
    </div>
  );
}
