import type { RealtimeChannel, RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import type { MessageRow } from '../types/database.ts';
import { supabase } from './supabase.ts';

export interface MessageRealtimeHandlers {
  onInsert?: (message: MessageRow) => void;
  onUpdate?: (message: MessageRow) => void;
  onDelete?: (oldMessage: Partial<MessageRow>) => void;
  onStatusChange?: (status: 'SUBSCRIBED' | 'TIMED_OUT' | 'CLOSED' | 'CHANNEL_ERROR') => void;
}

/**
 * Subscribes to live INSERT / UPDATE / DELETE events for messages in a single conversation.
 * Supabase enforces RLS on postgres_changes, so non-members never receive events.
 * Returns an unsubscribe cleanup function.
 */
export function subscribeToConversationMessages(
  conversationId: string,
  handlers: MessageRealtimeHandlers,
): () => void {
  if (!supabase || !conversationId) {
    return () => {};
  }

  const channel: RealtimeChannel = supabase
    .channel(`relay:messages:${conversationId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${conversationId}`,
      },
      (payload: RealtimePostgresChangesPayload<MessageRow>) => {
        if (payload.eventType === 'INSERT' && handlers.onInsert) {
          handlers.onInsert(payload.new);
        } else if (payload.eventType === 'UPDATE' && handlers.onUpdate) {
          handlers.onUpdate(payload.new);
        } else if (payload.eventType === 'DELETE' && handlers.onDelete) {
          handlers.onDelete(payload.old);
        }
      },
    )
    .subscribe((status) => {
      if (handlers.onStatusChange) {
        handlers.onStatusChange(status);
      }
    });

  return () => {
    void supabase?.removeChannel(channel);
  };
}

/**
 * Subscribes to all incoming messages visible to the authenticated user (via RLS).
 * Useful for updating chat list previews and unread counts in Phase 3.
 */
export function subscribeToInboxMessages(
  onInsert: (message: MessageRow) => void,
  onUpdate?: (message: MessageRow) => void,
): () => void {
  if (!supabase) {
    return () => {};
  }

  const channel: RealtimeChannel = supabase
    .channel('relay:inbox-messages')
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
      },
      (payload: RealtimePostgresChangesPayload<MessageRow>) => {
        if (payload.eventType === 'INSERT') {
          onInsert(payload.new);
        }
      },
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'messages',
      },
      (payload: RealtimePostgresChangesPayload<MessageRow>) => {
        if (payload.eventType === 'UPDATE' && onUpdate) {
          onUpdate(payload.new);
        }
      },
    )
    .subscribe();

  return () => {
    void supabase?.removeChannel(channel);
  };
}
