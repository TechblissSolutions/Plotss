"use client";

import { useState } from "react";
import { GuidedQuestions } from "@/ui/components/GuidedQuestions";
import type { QuestionContext, QuestionId } from "@/lib/enquiry-questions";

export function ReviewQuestions({ kind }: { kind: QuestionContext["kind"] }) {
  const [selected, setSelected] = useState<QuestionId[]>([]);
  return <section className="container-site space-y-4 py-6" aria-labelledby="review-questions">
    <h2 id="review-questions" className="market-heading">Ask for details</h2>
    <p className="text-sm text-stone">Try the guided questions. Nothing you enter here is submitted.</p>
    <GuidedQuestions context={{ kind }} selected={selected} select={setSelected} />
    <label className="market-label">Your own question
      <textarea className="market-field" maxLength={500} rows={3} />
    </label>
  </section>;
}
