import {useEffect,useRef,useState,type ComponentProps,type ReactNode} from 'react';
import {X} from 'lucide-react';
export const cn=(...parts:(string | boolean | undefined | null)[])=>parts.filter(Boolean).join(' ');
export function Button({variant='solid',size,className,...props}:ComponentProps<'button'> & {variant?:string;size?:string}) {
 return <button type="button" data-variant={variant} data-size={size} className={cn('rv-button',className)} {...props}/>;
}
export const Label='label', Input='input', Textarea='textarea', SheetHeader='header',SheetTitle='h2',SheetDescription='p';
export function Sheet({open,onOpenChange,children}:{open:boolean;onOpenChange:(v:boolean)=>void;children:ReactNode}) {
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
  const modal=ref.current!;
  if(open) modal.showModal(); else modal.close();
 },[open]);
 return <dialog ref={ref} aria-label="Workspace panel" onCancel={()=>onOpenChange(false)} onClick={e=>{if(e.target===ref.current)onOpenChange(false)}}>
 <button className="rv-dismiss" aria-label="Close panel" onClick={()=>onOpenChange(false)}><X size={20}/></button>{children}
 </dialog>
}
export function SheetContent({side,className,children}:{side?:string;className?:string;children:ReactNode}) {
 return <section className={cn('rv-sheet',className)} data-side={side}>{children}</section>
}
export function toast(message:string){window.dispatchEvent(new CustomEvent('review-message',{detail:message}))}
export function Feedback(){
 const [message,set]=useState('');
 useEffect(()=>{
  let timer=0;
  const onMessage=(e:Event)=>{set((e as CustomEvent<string>).detail);clearTimeout(timer);timer=window.setTimeout(()=>set(''),3500)};
  window.addEventListener('review-message',onMessage);
  return ()=>{clearTimeout(timer);window.removeEventListener('review-message',onMessage)};
 },[]);
 return <div role="status" className="rv-feedback">{message && 'Demo · '+message}</div>
}
