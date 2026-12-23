import React from "react";
import { View, TouchableOpacity, Text, Dimensions } from "react-native";
import UserAvatar from "@/components/UserAvatar";
import { Check, CheckCheck, CornerUpRight } from "lucide-react-native";
import { chatMessageStyles as styles } from "./styles";
import { type ChatMessage as ChatMessageAPIData } from "@/api/services/chatService";
import { colors } from "@/theme/tokens";

const SCREEN_WIDTH = Dimensions.get("window").width;
const MAX_BUBBLE_WIDTH = SCREEN_WIDTH * 0.78;

/** "7:42 pm" in the phone's locale. */
const timeOf = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
};

interface ChatMessageProps {
  message: ChatMessageAPIData;
  isSelected: boolean;
  isHighlighted: boolean;
  reactions: string[];
  isSent: boolean;
  /** The other person's photo URL; empty shows their initial. */
  chatUserAvatar: string;
  /** The other person's name, for the initial and the accessibility label. */
  chatUserName: string;
  /** Opens the other person's profile when their avatar is tapped. */
  onAvatarPress?: () => void;
  onPress: (msgId: string) => void;
  onLongPress: (msg: ChatMessageAPIData, event: any) => void;
  isMultiSelectMode: boolean;
  /** Show the other person's avatar beside this message (the last of a run from them). */
  showAvatar?: boolean;
  /** First / last of consecutive messages from the same person: sets corner shape and spacing. */
  isFirstInGroup?: boolean;
  isLastInGroup?: boolean;
}

function ChatMessage({
  message,
  isHighlighted,
  isSelected,
  reactions,
  isMultiSelectMode,
  isSent,
  chatUserAvatar,
  chatUserName,
  onAvatarPress,
  onPress,
  onLongPress,
  showAvatar = true,
  isFirstInGroup = true,
  isLastInGroup = true,
}: ChatMessageProps) {
  const deleted = message.is_deleted;
  const textStyle = [
    styles.messageText,
    isSent ? styles.messageTextSent : styles.messageTextReceived,
    deleted && styles.deletedText,
    deleted && (isSent ? styles.deletedTextSent : styles.deletedTextReceived),
  ];
  const metaStyle = [styles.metaText, isSent ? styles.metaTextSent : styles.metaTextReceived];
  // Read receipts are only meaningful on messages I sent.
  const read = Boolean(message.read_at || message.is_read);

  return (
    <View style={[styles.messageItemContainer, !isLastInGroup && styles.messageItemGrouped]}>
      <View
        style={[
          styles.messageWrapper,
          isSent ? styles.messageSent : styles.messageReceived,
          isSelected && styles.messageSelected,
          isHighlighted && styles.messageHighlighted,
        ]}
      >
        {isMultiSelectMode && (
          <TouchableOpacity
            accessibilityRole="checkbox"
            accessibilityLabel="Select message"
            accessibilityState={{ checked: !!isSelected }}
            style={styles.checkbox}
            onPress={() => onPress(message._id)}
          >
            {isSelected && <View style={styles.checkboxSelected} />}
          </TouchableOpacity>
        )}

        {!isSent &&
          (showAvatar ? (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={onAvatarPress}
              // While selecting messages, taps are for selecting, not navigating.
              disabled={!onAvatarPress || isMultiSelectMode}
              accessibilityRole="button"
              accessibilityLabel={`Open ${chatUserName}'s profile`}
            >
              <UserAvatar uri={chatUserAvatar} name={chatUserName} style={styles.messageAvatar} />
            </TouchableOpacity>
          ) : (
            <View style={styles.avatarSpacer} />
          ))}

        <TouchableOpacity
          activeOpacity={0.9}
          onLongPress={(e) => onLongPress(message, e)}
          onPress={() => onPress(message._id)}
          delayLongPress={300}
        >
          <View
            style={[
              styles.messageBubble,
              isSent ? styles.messageBubbleSent : styles.messageBubbleReceived,
              // Bubbles in a run join on the sender's side; only the first keeps a round top corner.
              !isFirstInGroup && (isSent ? styles.joinedTopSent : styles.joinedTopReceived),
              { maxWidth: MAX_BUBBLE_WIDTH },
            ]}
          >
            {message.is_forwarded && !deleted ? (
              <View style={styles.forwardedRow}>
                <CornerUpRight size={11} color={isSent ? "rgba(36, 26, 17,0.7)" : colors.textMuted} strokeWidth={2.2} />
                <Text style={[styles.forwardedText, isSent ? styles.forwardedTextSent : styles.forwardedTextReceived]}>
                  Forwarded
                </Text>
              </View>
            ) : null}

            <Text style={textStyle}>{deleted ? "This message was deleted" : message.message}</Text>

            <View style={styles.metaRow}>
              <Text style={metaStyle}>{timeOf(message.createdAt)}</Text>
              {isSent && !deleted ? (
                read ? (
                  <CheckCheck size={13} color="#241A11" strokeWidth={2.4} />
                ) : (
                  <Check size={13} color="rgba(36, 26, 17, 0.65)" strokeWidth={2.4} />
                )
              ) : null}
            </View>
          </View>

          {reactions.length > 0 && (
            <View style={styles.reactionsContainer}>
              {reactions.map((emoji, idx) => (
                <Text key={idx} style={styles.reactionBadge}>
                  {emoji}
                </Text>
              ))}
            </View>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const Message = React.memo(ChatMessage);
Message.displayName = "ChatMessage";
export default Message;
