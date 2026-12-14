import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { addCommitment, deleteCommitment, resetAdded } from "../api";
import { daysFromToday, prettyISO } from "../dates";
import { colors } from "../theme";

const EXAMPLES = [
  "Surprise quiz tomorrow 2 PM for 1 hour",
  "Submit lab report on Saturday 6 PM, needs 2 hours",
  "Coffee with friends tomorrow 4:30 PM for 1 hour",
];

export default function AddScreen({ onViewPlan }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [result, setResult] = useState(null);
  const [undone, setUndone] = useState(false);

  async function submit() {
    const clean = text.trim();
    if (clean.length < 5 || busy) return;
    setBusy(true);
    setError("");
    setInfo("");
    setResult(null);
    setUndone(false);
    try {
      const r = await addCommitment(clean);
      setResult(r);
      setText("");
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  async function undo() {
    try {
      await deleteCommitment(result.added.id);
      setUndone(true);
    } catch (e) {
      setError(e.message);
    }
  }

  async function clearAll() {
    try {
      await resetAdded();
      setResult(null);
      setError("");
      setInfo("Everything you added was cleared. Your plan is back to the original.");
    } catch (e) {
      setError(e.message);
    }
  }

  const added = result ? result.added : null;
  const plan = result ? result.plan : null;
  const diff = result ? result.diff : null;
  const nothingMoved = diff && diff.added.length === 0 && diff.removed.length === 0;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.heading}>Add something new</Text>
      <Text style={styles.sub}>
        Type it like you would text a friend. The AI understands it and re-plans your day.
      </Text>

      <TextInput
        style={styles.input}
        value={text}
        onChangeText={setText}
        placeholder="e.g. Surprise quiz tomorrow 2 PM for 1 hour"
        placeholderTextColor="#9CA3AF"
        multiline
        editable={!busy}
      />

      <View style={styles.chips}>
        {EXAMPLES.map((ex) => (
          <TouchableOpacity key={ex} style={styles.chip} onPress={() => setText(ex)}>
            <Text style={styles.chipText}>{ex}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity
        style={[styles.button, (busy || text.trim().length < 5) && { opacity: 0.5 }]}
        onPress={submit}
        disabled={busy || text.trim().length < 5}
      >
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Add and re-plan</Text>}
      </TouchableOpacity>
      {busy ? <Text style={styles.hint}>The AI is understanding your sentence. This takes a few seconds.</Text> : null}

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorTitle}>Could not add that</Text>
          <Text style={styles.errorText}>{error}</Text>
          <Text style={styles.errorText}>Tip: include a day (tomorrow, Friday) and, for meetings, a time.</Text>
        </View>
      ) : null}

      {info ? <Text style={styles.info}>{info}</Text> : null}

      {result && !undone ? (
        <View style={styles.resultCard}>
          <Text style={styles.okLabel}>✓ ADDED</Text>
          <Text style={styles.resultTitle}>{added.title}</Text>
          <Text style={styles.resultLine}>
            {added.kind === "event"
              ? `Event · ${prettyISO(added.date)}, ${added.start} - ${added.end}`
              : `Task · due ${prettyISO(added.date)} at ${added.due_time} · ${added.duration_min} min of work`}
          </Text>

          <Text style={styles.changeHeading}>What changed on {prettyISO(result.plan_date)}</Text>
          {diff.added.map((line, i) => (
            <Text key={`a${i}`} style={styles.diffAdd}>+ {line}</Text>
          ))}
          {diff.removed.map((line, i) => (
            <Text key={`r${i}`} style={styles.diffRemove}>− {line}</Text>
          ))}
          {nothingMoved ? <Text style={styles.resultLine}>No blocks moved on the timeline.</Text> : null}

          {plan.conflicts.length > 0 ? (
            <View style={styles.warn}>
              <Text style={styles.warnTitle}>Clashes the planner resolved</Text>
              {plan.conflicts.map((c, i) => (
                <Text key={`c${i}`} style={styles.warnText}>
                  • {c.title}: {c.reason}
                </Text>
              ))}
            </View>
          ) : null}

          {plan.unscheduled.length > 0 ? (
            <View style={styles.warn}>
              <Text style={styles.warnTitle}>Not enough time</Text>
              {plan.unscheduled.map((u, i) => (
                <Text key={`u${i}`} style={styles.warnText}>
                  • {u.title}: {u.minutes_left} min left. {u.reason}.
                </Text>
              ))}
            </View>
          ) : null}

          <View style={styles.actions}>
            <TouchableOpacity style={styles.primaryBtn} onPress={() => onViewPlan(daysFromToday(result.plan_date))}>
              <Text style={styles.primaryBtnText}>View updated plan</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.secondaryBtn} onPress={undo}>
              <Text style={styles.secondaryBtnText}>Undo</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {result && undone ? <Text style={styles.info}>Undone. Your plan is back to how it was.</Text> : null}

      <TouchableOpacity onPress={clearAll} style={styles.linkBtn}>
        <Text style={styles.linkText}>Clear everything I added</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 60 },
  heading: { fontSize: 24, fontWeight: "bold", color: colors.text },
  sub: { fontSize: 13, color: colors.sub, marginBottom: 12 },

  input: { backgroundColor: colors.card, borderRadius: 12, padding: 14, fontSize: 16, minHeight: 90, textAlignVertical: "top", color: colors.text },

  chips: { marginTop: 10 },
  chip: { backgroundColor: "#EEF2FF", borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 8, alignSelf: "flex-start" },
  chipText: { color: colors.primary, fontSize: 13 },

  button: { backgroundColor: colors.primary, borderRadius: 10, paddingVertical: 13, alignItems: "center", marginTop: 6 },
  buttonText: { color: "#fff", fontWeight: "600", fontSize: 15 },
  hint: { fontSize: 12, color: colors.sub, marginTop: 8 },

  errorBox: { backgroundColor: colors.errBg, borderLeftWidth: 5, borderLeftColor: colors.errBar, borderRadius: 10, padding: 12, marginTop: 14 },
  errorTitle: { fontWeight: "bold", color: colors.text },
  errorText: { color: colors.sub, fontSize: 13, marginTop: 3 },
  info: { color: colors.sub, fontSize: 13, marginTop: 14 },

  resultCard: { backgroundColor: colors.card, borderRadius: 12, padding: 14, marginTop: 16 },
  okLabel: { fontSize: 11, fontWeight: "bold", color: "#16A34A", marginBottom: 4 },
  resultTitle: { fontSize: 18, fontWeight: "bold", color: colors.text },
  resultLine: { fontSize: 13, color: colors.sub, marginTop: 3 },
  changeHeading: { fontSize: 13, fontWeight: "bold", color: colors.text, marginTop: 14, marginBottom: 4 },
  diffAdd: { fontSize: 13, color: "#15803D", backgroundColor: "#DDF6E6", padding: 6, borderRadius: 6, marginTop: 4, overflow: "hidden" },
  diffRemove: { fontSize: 13, color: "#B91C1C", backgroundColor: "#FEECEC", padding: 6, borderRadius: 6, marginTop: 4, overflow: "hidden" },

  warn: { backgroundColor: colors.warnBg, borderLeftWidth: 5, borderLeftColor: colors.warnBar, borderRadius: 8, padding: 10, marginTop: 12 },
  warnTitle: { fontWeight: "bold", fontSize: 13, color: colors.text },
  warnText: { fontSize: 12, color: colors.sub, marginTop: 3 },

  actions: { flexDirection: "row", marginTop: 16 },
  primaryBtn: { flex: 1, backgroundColor: colors.primary, borderRadius: 10, paddingVertical: 12, alignItems: "center", marginRight: 8 },
  primaryBtnText: { color: "#fff", fontWeight: "600" },
  secondaryBtn: { paddingHorizontal: 20, borderRadius: 10, borderWidth: 1, borderColor: colors.primary, alignItems: "center", justifyContent: "center" },
  secondaryBtnText: { color: colors.primary, fontWeight: "600" },

  linkBtn: { marginTop: 24, alignItems: "center" },
  linkText: { color: colors.sub, fontSize: 13, textDecorationLine: "underline" },
});