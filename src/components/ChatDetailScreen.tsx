import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Info,
  LogOut,
  Phone,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { Contact, Conversation, UserAccount } from '../types/relay.ts';
import { Avatar } from './Avatar.tsx';

interface ChatDetailScreenProps {
  conversation: Conversation;
  contacts: Contact[];
  account: UserAccount;
  onBack: () => void;
  onSendMessage: (conversationId: string, text: string) => void;
  onAddMember: (conversationId: string, contactId: string) => void;
  onRemoveMember: (conversationId: string, contactId: string) => void;
  onLeaveGroup: (conversationId: string) => void;
}

export function ChatDetailScreen({
  conversation,
  contacts,
  account,
  onBack,
  onSendMessage,
  onAddMember,
  onRemoveMember,
  onLeaveGroup,
}: ChatDetailScreenProps) {
  const [draft, setDraft] = useState('');
  const [showInfo, setShowInfo] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const isGroup = conversation.type === 'group';

  const contactById = useMemo(() => {
    const map = new Map<string, Contact>();
    for (const c of contacts) map.set(c.id, c);
    return map;
  }, [contacts]);

  const directContact = conversation.contactId
    ? contactById.get(conversation.contactId) ?? null
    : null;

  const groupMembers = useMemo(
    () =>
      conversation.memberIds
        .map((id) => contactById.get(id))
        .filter((c): c is Contact => Boolean(c)),
    [conversation.memberIds, contactById],
  );

  const addableContacts = useMemo(
    () => contacts.filter((c) => !conversation.memberIds.includes(c.id)),
    [contacts, conversation.memberIds],
  );

  useEffect(() => {
    setShowInfo(false);
    setShowAddMember(false);
    setDraft('');
  }, [conversation.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [conversation.messages.length, conversation.id]);

  const sendCurrentDraft = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendMessage(conversation.id, trimmed);
    setDraft('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.focus();
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendCurrentDraft();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (account.enterToSend && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendCurrentDraft();
    }
  };

  const handleDraftChange = (val: string) => {
    setDraft(val);
    const el = textareaRef.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
    }
  };

  const headerSubtitle = isGroup
    ? `${groupMembers.length + 1} members`
    : directContact?.isOnline
      ? 'Online'
      : directContact?.lastSeen ?? 'Offline';

  return (
    <div className="flex h-full w-full bg-white overflow-hidden">
      {/* Main Chat Pane */}
      <div className="flex flex-col flex-1 min-w-0 h-full">
        {/* Header */}
        <header className="h-[64px] px-3 sm:px-5 border-b border-[#FFE2C7] bg-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="lg:hidden h-10 w-10 rounded-full hover:bg-[#FFF4EA] text-[#7A3700] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => setShowInfo((prev) => !prev)}
              className="flex items-center gap-3 min-w-0 text-left cursor-pointer hover:opacity-90 transition-opacity"
            >
              <Avatar
                name={conversation.name}
                src={directContact?.photoUrl ?? conversation.photoUrl}
                size="sm"
                isGroup={isGroup}
                showPresence={!isGroup && Boolean(directContact)}
                isOnline={Boolean(directContact?.isOnline)}
              />
              <div className="min-w-0">
                <h2 className="text-[15px] font-bold text-[#7A3700] truncate">
                  {conversation.name}
                </h2>
                <p
                  className={`text-xs truncate ${
                    !isGroup && directContact?.isOnline
                      ? 'text-[#FF7900] font-semibold'
                      : 'text-[#9E4A00]'
                  }`}
                >
                  {headerSubtitle}
                </p>
              </div>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowInfo((prev) => !prev)}
            aria-label={isGroup ? 'View group members' : 'View contact details'}
            className="h-10 w-10 rounded-full hover:bg-[#FFF4EA] text-[#FF7900] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            {isGroup ? (
              <Users className="h-5 w-5" />
            ) : (
              <Info className="h-5 w-5" />
            )}
          </button>
        </header>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto bg-[#FFF4EA] px-3 sm:px-6 py-4">
          {conversation.messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6">
              <Avatar
                name={conversation.name}
                src={directContact?.photoUrl ?? conversation.photoUrl}
                size="lg"
                isGroup={isGroup}
              />
              <h3 className="mt-4 text-base font-bold text-[#7A3700]">
                {conversation.name}
              </h3>
              <p className="mt-1 text-sm text-[#9E4A00] max-w-xs">
                {isGroup
                  ? 'Group created. Send the first message to start chatting.'
                  : `Send a message to start chatting with ${conversation.name}.`}
              </p>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto flex flex-col gap-2">
              {conversation.messages.map((msg, index) => {
                const isMine = msg.senderId === 'me';
                const prev = index > 0 ? conversation.messages[index - 1] : null;
                const showSender =
                  isGroup && !isMine && (!prev || prev.senderId !== msg.senderId);

                return (
                  <div
                    key={msg.id}
                    className={`flex ${isMine ? 'justify-end' : 'justify-start'} ${
                      prev && prev.senderId === msg.senderId ? 'mt-0.5' : 'mt-1.5'
                    }`}
                  >
                    <div
                      className={`max-w-[82%] sm:max-w-[68%] px-3.5 py-2.5 rounded-2xl ${
                        isMine
                          ? 'bg-[#FF7900] text-white rounded-br-md'
                          : 'bg-white text-[#7A3700] border border-[#FFE2C7] rounded-bl-md'
                      }`}
                    >
                      {showSender && (
                        <p className="text-xs font-bold text-[#FF7900] mb-0.5">
                          {msg.senderName}
                        </p>
                      )}
                      <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                        {msg.text}
                      </p>
                      <div
                        className={`mt-1 flex items-center justify-end gap-1 ${
                          isMine ? 'text-white/85' : 'text-[#B85A00]'
                        }`}
                      >
                        <span className="text-[11px] tabular-nums leading-none">
                          {msg.timestamp}
                        </span>
                        {isMine && (
                          <span aria-label={msg.status ?? 'sent'} className="inline-flex">
                            {msg.status === 'sent' ? (
                              <Check className="h-3.5 w-3.5" strokeWidth={2.2} />
                            ) : (
                              <CheckCheck
                                className="h-3.5 w-3.5"
                                strokeWidth={msg.status === 'read' ? 2.7 : 2}
                              />
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Bottom Message Input */}
        <div className="px-3 sm:px-5 py-3 bg-white border-t border-[#FFE2C7] shrink-0 pb-safe">
          <form
            onSubmit={handleSubmit}
            className="max-w-3xl mx-auto flex items-end gap-2.5"
          >
            <textarea
              ref={textareaRef}
              rows={1}
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type a message..."
              aria-label="Message input"
              className="flex-1 min-h-[46px] max-h-32 resize-none rounded-2xl bg-[#FFF4EA] border border-[#FFE2C7] px-4 py-3 text-sm text-[#7A3700] placeholder:text-[#B85A00]/70 focus:outline-none focus:ring-2 focus:ring-[#FF7900] focus:bg-white"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              aria-label="Send message"
              className="h-[46px] w-[46px] rounded-full bg-[#FF7900] hover:bg-[#E66C00] disabled:opacity-45 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <Send className="h-4.5 w-4.5" />
            </button>
          </form>
        </div>
      </div>

      {/* Group Members Side Drawer */}
      {isGroup && showInfo && (
        <aside className="fixed inset-0 z-40 sm:static sm:w-[320px] bg-white sm:border-l border-[#FFE2C7] flex flex-col shrink-0 h-full">
          <div className="h-[64px] px-4 border-b border-[#FFE2C7] flex items-center justify-between shrink-0">
            <h3 className="text-base font-bold text-[#7A3700]">Group info</h3>
            <button
              type="button"
              onClick={() => setShowInfo(false)}
              aria-label="Close group info"
              className="h-10 w-10 rounded-full hover:bg-[#FFF4EA] text-[#9E4A00] flex items-center justify-center cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-5 space-y-5">
            <div className="flex flex-col items-center text-center">
              <Avatar
                name={conversation.name}
                src={conversation.photoUrl}
                size="xl"
                isGroup
              />
              <h4 className="mt-3 text-lg font-bold text-[#7A3700]">
                {conversation.name}
              </h4>
              <p className="text-xs text-[#9E4A00] tabular-nums">
                {groupMembers.length + 1} members · {conversation.messages.length}{' '}
                {conversation.messages.length === 1 ? 'message' : 'messages'}
              </p>
              {conversation.description && (
                <p className="mt-2 text-xs text-[#9E4A00] max-w-[240px]">
                  {conversation.description}
                </p>
              )}
            </div>

            <div className="pt-4 border-t border-[#FFE2C7]">
              <div className="flex items-center justify-between mb-3">
                <h5 className="text-sm font-bold text-[#7A3700]">Members</h5>
                <button
                  type="button"
                  onClick={() => setShowAddMember((prev) => !prev)}
                  className="min-h-[34px] px-2.5 rounded-lg border border-[#FF7900] text-[#FF7900] hover:bg-[#FF7900] hover:text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Add</span>
                </button>
              </div>

              {showAddMember && (
                <div className="mb-3 rounded-xl border border-[#FFC999] bg-[#FFF4EA] p-2.5">
                  {addableContacts.length === 0 ? (
                    <p className="text-xs text-[#9E4A00] px-1 py-1">
                      All contacts are already in this group.
                    </p>
                  ) : (
                    <ul className="space-y-1">
                      {addableContacts.map((contact) => (
                        <li
                          key={contact.id}
                          className="flex items-center justify-between gap-2 bg-white rounded-lg px-2.5 py-2"
                        >
                          <span className="text-xs font-medium text-[#7A3700] truncate">
                            {contact.displayName}
                          </span>
                          <button
                            type="button"
                            onClick={() => onAddMember(conversation.id, contact.id)}
                            className="text-xs font-semibold text-[#FF7900] hover:underline shrink-0 cursor-pointer"
                          >
                            Add
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <ul className="divide-y divide-[#FFE2C7]/70">
                {/* Current User */}
                <li className="py-2.5 flex items-center gap-2.5">
                  <Avatar
                    name={account.displayName}
                    src={account.photoUrl}
                    size="sm"
                    showPresence
                    isOnline={account.showOnlineStatus}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#7A3700] truncate">
                      {account.displayName} (You)
                    </p>
                    <p className="text-xs text-[#FF7900] font-medium">Admin</p>
                  </div>
                </li>

                {groupMembers.map((member) => (
                  <li
                    key={member.id}
                    className="py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        name={member.displayName}
                        src={member.photoUrl}
                        size="sm"
                        showPresence
                        isOnline={member.isOnline}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#7A3700] truncate">
                          {member.displayName}
                        </p>
                        <p className="text-xs text-[#9E4A00] tabular-nums truncate">
                          {member.phoneNumber}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveMember(conversation.id, member.id)}
                      aria-label={`Remove ${member.displayName}`}
                      title="Remove member"
                      className="h-8 w-8 rounded-lg text-[#9E4A00] hover:bg-[#FFF4EA] flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="p-4 border-t border-[#FFE2C7] shrink-0 pb-safe">
            <button
              type="button"
              onClick={() => onLeaveGroup(conversation.id)}
              className="w-full min-h-[42px] rounded-xl border border-[#FF7900] text-[#FF7900] hover:bg-[#FF7900] hover:text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Leave Group</span>
            </button>
          </div>
        </aside>
      )}

      {/* Direct Contact Details Modal */}
      {!isGroup && showInfo && directContact && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#7A3700]/35 px-4"
          role="dialog"
          aria-modal="true"
          aria-label="Contact details"
          onClick={() => setShowInfo(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white border border-[#FFE2C7] p-6 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowInfo(false)}
              aria-label="Close contact details"
              className="absolute top-3 right-3 h-10 w-10 rounded-full hover:bg-[#FFF4EA] text-[#9E4A00] flex items-center justify-center cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="flex flex-col items-center text-center pt-2">
              <Avatar
                name={directContact.displayName}
                src={directContact.photoUrl}
                size="xl"
                showPresence
                isOnline={directContact.isOnline}
              />
              <h3 className="mt-4 text-xl font-bold text-[#7A3700]">
                {directContact.displayName}
              </h3>
              <p className="mt-1 text-sm text-[#9E4A00] tabular-nums inline-flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-[#FF7900]" />
                <span>{directContact.phoneNumber}</span>
              </p>
              <p
                className={`mt-1 text-xs font-semibold ${
                  directContact.isOnline ? 'text-[#FF7900]' : 'text-[#B85A00]'
                }`}
              >
                {directContact.isOnline ? 'Online' : directContact.lastSeen}
              </p>
              <div className="mt-5 w-full rounded-2xl bg-[#FFF4EA] border border-[#FFE2C7] p-4 text-left">
                <p className="text-xs font-medium text-[#B85A00]">About</p>
                <p className="mt-1 text-sm text-[#7A3700]">
                  {directContact.about}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
