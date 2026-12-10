import { useState } from "react";
import { View, Text, Button, StyleSheet } from "react-native";
import { API_URL } from "./config";

export default function App() {
  const [status, setStatus] = useState("not checked yet");

  async function checkServer() {
    setStatus("checking...");
    try {
      const res = await fetch(`${API_URL}/api/health`);
      const data = await res.json();
      setStatus("Server says: " + data.status);
    } catch (e) {
      setStatus("Failed: " + e.message);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>KGP Secretary</Text>
      <Text style={styles.status}>{status}</Text>
      <Button title="Check server" onPress={checkServer} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  title: { fontSize: 28, fontWeight: "bold", marginBottom: 16 },
  status: { fontSize: 16, marginBottom: 16 },
});
