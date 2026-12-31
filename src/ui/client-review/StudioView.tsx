import { Button, Label, Textarea, cn, toast } from "./controls";
import { useState } from "react";

import { MILESTONES, REVISIONS_INCLUDED, SCENES, STUDIO_PROJECTS, matchesQuery, type Revision } from "./review-data";

import { Block, Empty, Metrics, PageHead, Status, keyAction, type ViewProps } from "./ui";

const TONE = { Delivered: "ok", "In progress": "warn", Requested: "key" } as const;

export function StudioView({ query, resetQuery }: ViewProps) {
  const [projectId, setProjectId] = useState(STUDIO_PROJECTS[0]?.id ?? "");
  const [added, setAdded] = useState<Record<string, Revision[]>>({});
  const [scene, setScene] = useState(SCENES[0] ?? "");
  const [note, setNote] = useState("");
  const [error, setError] = useState(false);

  const project = STUDIO_PROJECTS.find((p) => p.id === projectId) ?? STUDIO_PROJECTS[0];
  if (!project) return null;
  const revisions = [...(added[project.id] ?? []), ...project.revisions];
  const left = Math.max(0, REVISIONS_INCLUDED - revisions.length);
  const projects = STUDIO_PROJECTS.filter((p) => matchesQuery(query, p.name, p.kind, p.plan));

  return (
    <>
      <PageHead eyebrow="Haddad Properties · Plotss Studio" title={project.name} />
      <Metrics
        items={[
          { label: "Package", value: <span className="font-sans text-lg">{project.plan}</span>, note: `${project.price} (illustrative)` },
          { label: "Stage", value: <span className="font-sans text-lg">{MILESTONES[project.milestone]}</span>, note: `Step ${project.milestone + 1} of ${MILESTONES.length}` },
          { label: "Revisions used", value: `${revisions.length} / ${REVISIONS_INCLUDED}` },
          { label: "Projects", value: STUDIO_PROJECTS.length },
        ]}
      />
      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid min-w-0 content-start gap-10">
          <Block id="preview" title="Project preview">
            <figure className="dark mt-4 overflow-hidden">
              <div className="aspect-[16/9] overflow-hidden">
                <img key={project.id} src={project.image} alt={`Still from the ${project.name} film`} className="img-cover anim-kenburns" />
              </div>
              <figcaption className="flex flex-wrap justify-between gap-x-6 gap-y-1 px-4 py-3 text-sm">
                <span>
                  {project.kind} · {project.plan} film
                </span>
                <span className="eyebrow text-muted-foreground">Still frame · demo footage</span>
              </figcaption>
            </figure>
            {projects.length === 0 ? (
              <Empty action="Clear search" onAction={resetQuery}>
                No project matches.
              </Empty>
            ) : (
              <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {projects.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      aria-pressed={p.id === project.id}
                      onClick={() => {
                        setProjectId(p.id);
                        setNote("");
                        setError(false);
                      }}
                      className={cn("block w-full cursor-pointer border-t-2 pt-2 text-left text-sm", p.id === project.id ? "border-signal" : "border-transparent text-muted-foreground hover:text-foreground")}
                    >
                      <img src={p.image} alt="" loading="lazy" className="aspect-[16/10] w-full object-cover" />
                      <span className="mt-2 block truncate font-medium">{p.name}</span>
                      <span className="block text-xs text-muted-foreground">{p.kind}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Block>
          <Block id="milestones" title="Milestones">
            <ol className="mt-4 grid gap-3 sm:grid-cols-5">
              {MILESTONES.map((m, n) => (
                <li key={m} aria-current={n === project.milestone ? "step" : undefined} className={cn("border-t-2 pt-2 text-sm", n < project.milestone ? "border-verified" : n === project.milestone ? "border-signal font-medium" : "border-line text-muted-foreground")}>
                  <span className="num block text-xs text-muted-foreground">{String(n + 1).padStart(2, "0")}</span>
                  {m}
                  <span className="block text-xs font-normal text-muted-foreground">{n < project.milestone ? "Done" : n === project.milestone ? "In progress" : "To come"}</span>
                </li>
              ))}
            </ol>
          </Block>
        </div>
        <Block id="revisions" title="Revisions">
          <form
            noValidate
            className="border-b border-line py-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!note.trim()) return setError(true);
              setAdded((a) => ({ ...a, [project.id]: [{ id: `R${revisions.length + 1}`, scene, note: note.trim(), when: "Just now", state: "Requested" }, ...(a[project.id] ?? [])] }));
              setNote("");
              setError(false);
              toast("Revision requested");
            }}
          >
            <fieldset disabled={left === 0} className="grid gap-3">
              <legend className="mb-3 text-sm text-muted-foreground">{left === 0 ? `All ${REVISIONS_INCLUDED} included revisions are used.` : `${left} of ${REVISIONS_INCLUDED} included revisions left.`}</legend>
              <div className="grid gap-1.5">
                <Label id="scene-label">Scene</Label>
                <select aria-labelledby="scene-label" value={scene} onChange={e=>setScene(e.currentTarget.value)} disabled={left === 0}>
                    {SCENES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="rev-note">What should change?</Label>
                <Textarea id="rev-note" value={note} onChange={(e) => setNote(e.target.value)} aria-invalid={error} aria-describedby={error ? "rev-error" : undefined} />
                {error ? (
                  <p id="rev-error" role="alert" className="text-sm text-destructive">
                    Describe the change you want.
                  </p>
                ) : null}
              </div>
              <Button type="submit" className={`justify-self-start ${keyAction}`}>
                Request revision
              </Button>
            </fieldset>
          </form>
          {revisions.length === 0 ? (
            <Empty>No revisions yet.</Empty>
          ) : (
            <ol aria-label="Revision history">
              {revisions.map((r) => (
                <li key={r.id} className="border-b border-line py-3 text-sm">
                  <p className="flex justify-between gap-3">
                    <span className="num text-xs text-muted-foreground">
                      {r.id} · {r.when}
                    </span>
                    <Status tone={TONE[r.state]}>
                      <span className="text-xs">{r.state}</span>
                    </Status>
                  </p>
                  <p className="mt-1 font-medium">{r.scene}</p>
                  <p className="text-muted-foreground">{r.note}</p>
                </li>
              ))}
            </ol>
          )}
        </Block>
      </div>
    </>
  );
}
