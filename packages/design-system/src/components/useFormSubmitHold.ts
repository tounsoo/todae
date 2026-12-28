import { FORM_ROOTS } from './Form.model.js';
import { listenOnRoot } from '../internal/rootListeners.js';
import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react';

export type SubmitDraft = { unreadable: true; flag: () => void } | { unreadable?: false; commit: () => void };

// The submits whose invalid text has been given focus, so a form with several unreadable inputs focuses one of them, not the last.
const focused = new WeakSet<Event>();

type Held = { form: HTMLFormElement; submitter: HTMLElement | null };

// The submit again, from the same submitter while it still belongs to the form.
function send({ form, submitter }: Held) {
  form.requestSubmit(submitter?.isConnected && (submitter as HTMLButtonElement).form === form ? submitter : undefined);
}

// The attribute the input carries its commit count in, so the page itself says which commit it shows.
const COUNT = 'data-todae-commits';

// The one watcher of a held submit, started when the submit is held and standing on the input's root node, not on the input: a capture listener folds every later submit of the form into the held one (the newest submitter is kept), and a MutationObserver sends it once, when the input is gone from the page or the page shows its commit. Both run outside React's commit, so a product's `onSubmit` sees the whole layout commit (the DOM, refs and layout effects, not passive effects, which a commit outside a discrete event runs later) and may call `flushSync`.
function watch(node: HTMLElement, held: Held, behind: (node: HTMLElement) => boolean, end: () => void) {
  const root = node.getRootNode();
  // Not a copy of the input's listener: that one is removed when the input's effects turn off (an Activity or a Suspense boundary hides it), and the watcher still has to fold then.
  // It joins the inputs' shared listener on the root, after the inputs mounted so far, as a listener of its own would.
  const stop = listenOnRoot(root, 'submit', (event) => (event.target === held.form ? fold(held, event) : undefined));
  const observer = new MutationObserver(() => {
    if (node.isConnected && behind(node)) return;
    stop();
    observer.disconnect();
    end();
    if (held.form.isConnected) send(held);
  });
  observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: [COUNT] });
}

// A later submit of the form joins the held one: cancelled, and the newest submitter is the one that is sent.
function fold(held: Held, event: Event): 'stop' {
  event.preventDefault();
  event.stopImmediatePropagation();
  held.submitter = (event as SubmitEvent).submitter;
  // The other handlers on the shared listener don't hear it either.
  return 'stop';
}

export function useFormSubmitHold(
  input: RefObject<HTMLInputElement | null>,
  read: () => SubmitDraft | null,
): { committed: () => void; waiting: () => boolean; mark: { [COUNT]: number } } {
  // `asked` counts the commits at once, and `count` is that number as state, which the input renders for the page to show.
  const [count, setCount] = useState(0);
  const asked = useRef(0);
  const held = useRef<Held | null>(null);
  const latest = useRef(read);
  // A hidden input's ref is cleared, so the element the watcher saw is asked, not `input.current`.
  const behind = useCallback((node: HTMLElement | null) => asked.current !== Number(node?.getAttribute(COUNT) ?? 0), []);
  // For event handlers: render does not read it.
  const waiting = useCallback(() => behind(input.current), [behind, input]);

  useLayoutEffect(() => {
    latest.current = read;
  });

  useLayoutEffect(() => {
    const node = input.current;
    if (!node) return;
    // Every input on the root shares one listener (rootListeners.ts); `'stop'` keeps the handlers after this one from hearing the submit.
    const onSubmit = (event: Event): 'stop' | void => {
      if (event.target !== node.form) return;
      // A submit while one is held joins it.
      if (held.current) return fold(held.current, event);
      const draft = latest.current();
      const submitter = (event as SubmitEvent).submitter;
      if (draft?.unreadable) {
        draft.flag();
        // A check that runs blocks it: the browser's before `submit` fires, or Form.Root's, which words the error and so has to hear the event. Where none will run, a plain `noValidate` form or a submitter with `formNoValidate` (in a Form.Root too, whose own handler would send it), nothing else stops the old number going out. It is cancelled, and focus moves to the text so the person hears which field is invalid. Not `stopImmediatePropagation`: the other inputs of the form listen on this node too, and each flags its own text.
        const form = event.target as HTMLFormElement;
        if ((form.noValidate && !FORM_ROOTS.has(form)) || (submitter as HTMLButtonElement | null)?.formNoValidate) {
          event.preventDefault();
          event.stopPropagation();
          // The first unreadable input in the order the inputs listen, which is the order they mounted in, takes focus.
          if (!focused.has(event)) {
            focused.add(event);
            node.focus();
          }
        }
        return;
      }
      if (!draft && !waiting()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const hold: Held = { form: event.target as HTMLFormElement, submitter };
      held.current = hold;
      watch(node, hold, behind, () => {
        if (held.current === hold) held.current = null;
      });
      draft?.commit();
      return 'stop';
    };
    return listenOnRoot(node.getRootNode(), 'submit', onSubmit);
  }, [input, waiting, behind]);

  return {
    committed: () => {
      asked.current += 1;
      setCount(asked.current);
    },
    waiting,
    mark: { [COUNT]: count },
  };
}
