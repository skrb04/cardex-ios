import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Search, Shield } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { PrivacyToggle } from "@/components/clan/PrivacyToggle";

type ClanSearchRow = {
  id: string;
  name: string;
  code: string | null;
  is_private: boolean;
  member_count: number;
  leader_name: string | null;
  request_status: string | null;
};

function joinMessage(outcome: string, clanName: string | null) {
  const name = clanName || "that clan";
  const map: Record<string, string> = {
    joined: `Welcome to ${name}`,
    requested: `Request sent to ${name} — a leader has to approve it`,
    already_in_clan: "You're already in a clan — leave it first",
    clan_full: `${name} is full — clans can have up to 50 members`,
    not_found: "No clan matched that code",
  };
  return map[outcome] ?? "Something went wrong";
}

export function NoClanPanel({
  pending,
  onChange,
}: {
  pending: { id: string; clanName: string; status: string }[];
  onChange: () => void;
}) {
  const [code, setCode] = useState("");
  const [term, setTerm] = useState("");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPrivate, setNewPrivate] = useState(false);

  const results = useQuery({
    queryKey: ["clan-search", query],
    enabled: query.trim().length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("search_clans", { _q: query.trim() });
      if (error) throw error;
      return (data ?? []) as unknown as ClanSearchRow[];
    },
  });

  const join = useMutation({
    mutationFn: async (vars: { code?: string; clanId?: string }) => {
      const { data, error } = await supabase.rpc("join_clan", {
        ...(vars.code ? { _code: vars.code } : {}),
        ...(vars.clanId ? { _clan_id: vars.clanId } : {}),
      });
      if (error) throw new Error(error.message);
      const row = ((data ?? []) as { outcome: string; clan_name: string | null }[])[0];
      return { outcome: row?.outcome ?? "not_found", name: row?.clan_name ?? null };
    },
    onSuccess: ({ outcome, name }) => {
      if (outcome === "joined" || outcome === "requested") {
        toast.success(joinMessage(outcome, name));
        setCode("");
        onChange();
        void results.refetch();
        return;
      }
      toast.error(joinMessage(outcome, name));
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("create_clan", {
        _name: newName.trim(),
        _is_private: newPrivate,
      });
      if (error) throw new Error(error.message);
      const row = ((data ?? []) as { outcome: string; code: string | null }[])[0];
      const outcome = row?.outcome ?? "invalid_name";
      if (outcome === "name_taken") throw new Error("That clan name is taken");
      if (outcome === "invalid_name") throw new Error("Clan names are 3–24 characters");
      if (outcome === "already_in_clan")
        throw new Error("You're already in a clan — leave it first");
      return row?.code ?? "";
    },
    onSuccess: (clanCode) => {
      toast.success(`Clan created — your code is ${clanCode}`);
      setNewName("");
      setCreating(false);
      onChange();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <>
      {pending.length > 0 && (
        <section className="tech-panel mt-4 p-4">
          <h2 className="font-data text-sm font-bold uppercase text-accent">Waiting on approval</h2>
          <ul className="mt-2 space-y-1.5">
            {pending.map((row) => (
              <li key={row.id} className="font-data text-xs text-muted-foreground">
                {row.clanName} — request pending
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="tech-panel mt-4 p-4">
        <h2 className="font-data text-sm font-bold uppercase text-accent">01 // Clan code</h2>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const value = code.trim().toUpperCase();
            if (value.length < 4) {
              toast.error("Enter the full clan code");
              return;
            }
            join.mutate({ code: value });
          }}
        >
          <input
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            placeholder="AB12CD"
            autoCapitalize="characters"
            spellCheck={false}
            className="flex-1 rounded-md border border-border bg-background px-3 py-2.5 font-data text-sm outline-none focus:border-primary"
          />
          <button
            type="submit"
            disabled={join.isPending}
            className="tech-button bg-primary px-4 text-[0.65rem] text-primary-foreground disabled:opacity-60"
          >
            {join.isPending ? "…" : "Join"}
          </button>
        </form>
      </section>

      <section className="tech-panel mt-4 p-4">
        <h2 className="font-data text-sm font-bold uppercase text-accent">02 // Search clans</h2>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setQuery(term);
          }}
        >
          <input
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Clan name"
            className="flex-1 rounded-md border border-border bg-background px-3 py-2.5 font-data text-sm outline-none focus:border-primary"
          />
          <button
            type="submit"
            className="tech-button flex items-center gap-2 bg-secondary px-4 text-[0.65rem]"
          >
            <Search className="size-4" aria-hidden="true" />
            Find
          </button>
        </form>

        {query.trim() && results.isLoading ? (
          <p className="mt-3 text-xs text-muted-foreground">Searching…</p>
        ) : null}
        {query.trim() && !results.isLoading && (results.data ?? []).length === 0 ? (
          <p className="mt-3 text-xs text-muted-foreground">No clans matched that name.</p>
        ) : null}

        <ul className="mt-3 space-y-2">
          {(results.data ?? []).map((row) => (
            <li
              key={row.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold uppercase">{row.name}</p>
                <p className="font-data text-[0.6rem] uppercase tracking-[0.14em] text-muted-foreground">
                  {row.is_private ? "Private" : "Public"} · {row.member_count}/50 members ·{" "}
                  {row.leader_name || "Spotter"}
                </p>
              </div>
              <button
                type="button"
                disabled={
                  join.isPending ||
                  row.request_status === "pending" ||
                  Number(row.member_count) >= 50
                }
                onClick={() => join.mutate({ clanId: row.id })}
                className="tech-button shrink-0 bg-primary px-3 py-2 text-[0.6rem] text-primary-foreground disabled:opacity-60"
              >
                {Number(row.member_count) >= 50
                  ? "Full"
                  : row.request_status === "pending"
                    ? "Pending"
                    : row.is_private
                      ? "Request"
                      : "Join"}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="tech-panel mt-4 p-4">
        <h2 className="font-data text-sm font-bold uppercase text-accent">03 // Start your own</h2>
        {creating ? (
          <div className="mt-3 space-y-3">
            <label className="block">
              <span className="text-[0.65rem] uppercase tracking-[0.16em] text-muted-foreground">
                Clan name
              </span>
              <input
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                placeholder="Night Shift Spotters"
                className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2.5 font-data text-sm outline-none focus:border-primary"
              />
            </label>
            <PrivacyToggle isPrivate={newPrivate} onChange={setNewPrivate} />
            <button
              type="button"
              onClick={() => create.mutate()}
              disabled={create.isPending}
              className="tech-button flex w-full items-center justify-center gap-2 bg-primary py-3 text-[0.65rem] text-primary-foreground disabled:opacity-60"
            >
              <Shield className="size-4" aria-hidden="true" />
              {create.isPending ? "Creating…" : "Create clan — you become leader"}
            </button>
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="tech-button w-full border border-border py-2.5 text-[0.65rem] text-muted-foreground"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="tech-button mt-3 flex w-full items-center justify-center gap-2 bg-secondary py-3 text-[0.65rem]"
          >
            <Plus className="size-4" aria-hidden="true" />
            Create a clan
          </button>
        )}
      </section>
    </>
  );
}

export default NoClanPanel;
