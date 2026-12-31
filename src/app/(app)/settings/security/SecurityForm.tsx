"use client";

import { useActionState } from "react";
import { changeSecurity, type SecurityFormState } from "./actions";

export function SecurityForm({ factors, verified }: {
  factors: { id: string; label: string }[];
  verified: boolean;
}) {
  const [state, action, pending] = useActionState<SecurityFormState, FormData>(async (current, form) => {
    const next = await changeSecurity(form);
    return { ...next, enrollment: next.enrollment ?? current.enrollment };
  }, {});
  const choices = state.enrollment ? [{ id: state.enrollment.id, label: "New authenticator" }] : factors;
  const button = "rounded-md border border-line px-3 py-2 text-sm font-medium";
  return <form action={action} className="mt-4 space-y-4">
    {state.error && <p role="alert" className="text-sm text-clay">{state.error}</p>}
    {state.enrollment && <div>
      <p className="text-sm">Add this setup key to your authenticator app.</p>
      <code className="block break-all select-all">{state.enrollment.secret}</code>
    </div>}
    {choices.length > 0 && <>
      <label className="block text-sm">Authenticator
        <select name="factorId" className="ml-2 rounded-md border border-line p-2">
          {choices.map(factor => <option key={factor.id} value={factor.id}>{factor.label}</option>)}
        </select>
      </label>
      <label className="block text-sm">Verification code
        <input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="ml-2 w-32 rounded-md border border-line p-2" />
      </label>
      <button disabled={pending} name="operation" value="verify" className={button}>Verify code</button>
      {verified && !state.enrollment && <button disabled={pending} name="operation" value="remove" className={`ml-2 ${button}`}>Remove selected authenticator</button>}
    </>}
    {(!factors.length || verified) && !state.enrollment &&
      <button disabled={pending} name="operation" value="enroll" className={`block ${button}`}>Set up authenticator</button>}
  </form>;
}
