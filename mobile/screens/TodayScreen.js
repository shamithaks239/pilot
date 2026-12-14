import { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
} from "react-native";
import { getPlan, getExplain, getHealth, syncMessages } from "../api";
import { addDays, dayLabel, prettyDay, toISO } from "../dates";
import { colors, kindStyle } from "../theme";

function minutesToText(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m}m`;
}

function BlockRow({ block }) {
  const style = kindStyle[block.kind] || kindStyle.event;
  return (
    <View style={styles.row}>
      <View style={styles.timeCol}>
        <Text style={styles.timeStart}>{block.start}</Text>
        <Text style={styles.timeEnd}>{block.end}</Text>
      </View>
      <View style={[styles.card, { backgroundColor: style.bg, borderLeftColor: style.bar }]}>
        <Text style={styles.cardTitle}>{block.title}</Text>
        {block.note ? <Text style={styles.cardNote}>{block.note}</Text> : null}
        <Text style={[styles.kindTag, { color: style.bar }]}>{style.label}</Text>
      </View>
    </View>
  );
}

export default function TodayScreen({ dayOffset, onChangeDay }) {
  const [plan, setPlan] = useState(null);
  const [note, setNote] = useState("");
  const [synced, setSynced] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");

  const day = addDays(new Date(), dayOffset);
  const dayISO = toISO(day);

  // Remembers which day is on screen, so a slow answer for an old day is ignored
  const latestDay = useRef(dayISO);
  latestDay.current = dayISO;

  const load = useCallback(async () => {
    setError("");
    try {
      const health = await getHealth();
      setSynced(health.synced);

      const p = await getPlan(dayISO);
      if (latestDay.current !== dayISO) return;
      setPlan(p);
      setNote("");

      // The AI note comes later, so the timeline appears immediately
      getExplain(dayISO)
        .then((r) => {
          if (latestDay.current === dayISO) setNote(r.text);
        })
        .catch(() => {});
    } catch (e) {
      setError(e.message);
    }
    setLoading(false);
  }, [dayISO]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function runSync() {
    setSyncing(true);
    setError("");
    try {
      await syncMessages();
      await load();
    } catch (e) {
      setError(e.message);
    }
    setSyncing(false);
  }

  return (
    <View style={styles.screen}>
      {/* Day switcher */}
      <View style={styles.dayBar}>
        <TouchableOpacity style={styles.arrow} onPress={() => onChangeDay(dayOffset - 1)}>
          <Text style={styles.arrowText}>‹</Text>
        </TouchableOpacity>
        <View style={styles.dayCenter}>
          <Text style={styles.dayTitle}>{dayLabel(dayOffset, day)}</Text>
          <Text style={styles.daySub}>{prettyDay(day)}</Text>
        </View>
        <TouchableOpacity style={styles.arrow} onPress={() => onChangeDay(dayOffset + 1)}>
          <Text style={styles.arrowText}>›</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Not synced yet */}
        {!synced && !syncing ? (
          <View style={[styles.banner, { backgroundColor: colors.warnBg, borderLeftColor: colors.warnBar }]}>
            <Text style={styles.bannerTitle}>Your messages are not read yet</Text>
            <Text style={styles.bannerText}>
              Tap Sync so the AI can read your Gmail, WhatsApp and LinkedIn messages and add them to your plan.
            </Text>
            <TouchableOpacity style={styles.button} onPress={runSync}>
              <Text style={styles.buttonText}>Sync messages</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {syncing ? (
          <View style={styles.banner}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.bannerText}>AI is reading your messages... the first time can take about a minute.</Text>
          </View>
        ) : null}

        {/* Error */}
        {error ? (
          <View style={[styles.banner, { backgroundColor: colors.errBg, borderLeftColor: colors.errBar }]}>
            <Text style={styles.bannerTitle}>Something went wrong</Text>
            <Text style={styles.bannerText}>{error}</Text>
            <TouchableOpacity style={styles.button} onPress={onRefresh}>
              <Text style={styles.buttonText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* First load */}
        {loading && !plan ? <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} size="large" /> : null}

        {/* The plan */}
        {plan ? (
          <View>
            <View style={styles.statsRow}>
              <Text style={styles.stat}>{plan.stats.classes} classes</Text>
              <Text style={styles.stat}>{plan.stats.events} events</Text>
              <Text style={styles.stat}>{minutesToText(plan.stats.work_minutes)} focus</Text>
            </View>

            {note ? (
              <View style={styles.noteCard}>
                <Text style={styles.noteLabel}>YOUR SECRETARY SAYS</Text>
                <Text style={styles.noteText}>{note}</Text>
              </View>
            ) : null}

            {plan.blocks.length === 0 ? <Text style={styles.empty}>Nothing planned for this day.</Text> : null}

            {plan.blocks.map((b, i) => (
              <BlockRow key={`${b.start}-${b.title}-${i}`} block={b} />
            ))}

            {plan.conflicts.map((c, i) => (
              <View
                key={`c-${i}`}
                style={[styles.banner, { backgroundColor: colors.warnBg, borderLeftColor: colors.warnBar }]}
              >
                <Text style={styles.bannerTitle}>Clash: {c.title}</Text>
                <Text style={styles.bannerText}>{c.reason}</Text>
              </View>
            ))}

            {plan.unscheduled.map((u, i) => (
              <View
                key={`u-${i}`}
                style={[styles.banner, { backgroundColor: colors.errBg, borderLeftColor: colors.errBar }]}
              >
                <Text style={styles.bannerTitle}>No time for: {u.title}</Text>
                <Text style={styles.bannerText}>
                  {minutesToText(u.minutes_left)} left. {u.reason}.
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  dayBar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 8 },
  arrow: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  arrowText: { fontSize: 26, color: colors.primary, marginTop: -3 },
  dayCenter: { flex: 1, alignItems: "center" },
  dayTitle: { fontSize: 22, fontWeight: "bold", color: colors.text },
  daySub: { fontSize: 13, color: colors.sub },
  content: { padding: 16, paddingBottom: 40 },

  statsRow: { flexDirection: "row", marginBottom: 12 },
  stat: { backgroundColor: colors.card, color: colors.text, fontSize: 13, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, marginRight: 8, overflow: "hidden" },

  noteCard: { backgroundColor: colors.card, borderRadius: 12, padding: 14, marginBottom: 14 },
  noteLabel: { fontSize: 11, fontWeight: "bold", color: colors.primary, marginBottom: 4 },
  noteText: { fontSize: 14, color: colors.text, lineHeight: 20 },

  row: { flexDirection: "row", marginBottom: 10 },
  timeCol: { width: 52, paddingTop: 2 },
  timeStart: { fontSize: 13, fontWeight: "bold", color: colors.text },
  timeEnd: { fontSize: 12, color: colors.sub },
  card: { flex: 1, borderRadius: 10, borderLeftWidth: 5, padding: 10 },
  cardTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  cardNote: { fontSize: 12, color: colors.sub, marginTop: 2 },
  kindTag: { fontSize: 10, fontWeight: "bold", marginTop: 6 },

  banner: { backgroundColor: colors.card, borderLeftWidth: 5, borderLeftColor: colors.primary, borderRadius: 10, padding: 12, marginBottom: 12 },
  bannerTitle: { fontSize: 14, fontWeight: "bold", color: colors.text, marginBottom: 2 },
  bannerText: { fontSize: 13, color: colors.sub },
  button: { backgroundColor: colors.primary, borderRadius: 8, paddingVertical: 10, alignItems: "center", marginTop: 10 },
  buttonText: { color: "#fff", fontWeight: "600" },
  empty: { textAlign: "center", color: colors.sub, marginVertical: 30 },
});