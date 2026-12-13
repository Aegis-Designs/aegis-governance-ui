/**
 * The one muted line under the filter row: what changed since this page opened
 * (0.5.0). It reads the session timeline utils/drift.ts already keeps, and folds
 * an edit and the restore that follows it into one story: "X was edited outside
 * Git. Fleet put it back 9s later." That is the drift moment the demo shows.
 */
import { TimelineEvent } from '../types';
import { COPY } from './copy';

export interface Story {
  seq: number;
  at: number;
  text: string;
  kind: TimelineEvent['kind'] | 'putback';
}

const objName = (e: TimelineEvent) => `${ e.namespace ? `${ e.namespace }/` : '' }${ e.name }`;
const key = (e: TimelineEvent) => `${ e.type }/${ e.namespace || '' }/${ e.name }`;

/** Events folded into stories, oldest first. */
export function stories(events: TimelineEvent[]): Story[] {
  const out: Story[] = [];
  const openEdit: Record<string, { story: Story; at: number }> = {};

  for (const e of events || []) {
    const k = key(e);

    switch (e.kind) {
    case 'edited': {
      const story: Story = {
        seq: e.seq, at: e.at, kind: 'edited', text: COPY.drift.edited(objName(e))
      };

      // A second edit before the restore keeps the first edit's time, so "put back" counts from it.
      if (!openEdit[k]) {
        openEdit[k] = { story, at: e.at };
        out.push(story);
      }
      break;
    }
    case 'restored': {
      const open = openEdit[k];

      if (open) {
        open.story.kind = 'putback';
        open.story.text = COPY.drift.putBack(objName(e), Math.max(0, Math.round((e.at - open.at) / 1000)));
        open.story.seq = e.seq;
        delete openEdit[k];
      } else {
        out.push({
          seq: e.seq, at: e.at, kind: 'restored', text: e.race ? COPY.drift.putBack(objName(e), 0) : COPY.drift.restored(objName(e))
        });
      }
      break;
    }
    case 'added':
      out.push({
        seq: e.seq, at: e.at, kind: e.kind, text: COPY.drift.added(objName(e))
      });
      break;
    case 'removed':
      out.push({
        seq: e.seq, at: e.at, kind: e.kind, text: COPY.drift.removed(objName(e))
      });
      break;
    case 'commit':
      out.push({
        seq: e.seq, at: e.at, kind: e.kind, text: COPY.drift.commit(e.name, e.commit || 'a new commit')
      });
      break;
    default:
      out.push({
        seq: e.seq, at: e.at, kind: e.kind, text: COPY.drift.modified(e.detail)
      });
    }
  }

  return out;
}

/** The line itself: the latest story, or how long nothing has changed. */
export function driftLine(events: TimelineEvent[], startedAt: number | null, now: number): { text: string; all: Story[]; quiet: boolean } {
  const all = stories(events);
  const latest = [...all].sort((a, b) => a.seq - b.seq).pop();

  if (latest) {
    return {
      text: latest.text, all, quiet: false
    };
  }
  const min = typeof startedAt === 'number' ? Math.floor((now - startedAt) / 60000) : 0;

  return {
    text: min < 1 ? COPY.drift.quietUnder : COPY.drift.quiet(min), all, quiet: true
  };
}

