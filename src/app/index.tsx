import AsyncStorage from '@react-native-async-storage/async-storage';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';

const C = {
  bg: '#080D19', card: '#111B2D', light: '#192740',
  blue: '#4388FF', white: '#FFFFFF', muted: '#8B9BB4',
  border: '#24334B', green: '#25C58A', red: '#F16D75',
};

type Ticket = {
  id: string;
  title: string;
  type: string;
  destination: string;
  date: string;
};

type Transaction = {
  id: string;
  label: string;
  amount: number;
  date: string;
};

type Page = 'Home' | 'Scanner' | 'Wallet' | 'Tickets' | 'Profile' | 'Create' | 'TicketDetail' | 'ScanResult';

const STORAGE = '@playworld_v2';

export default function HomeScreen() {
  const [page, setPage] = useState<Page>('Home');
  const [currency, setCurrency] = useState<'AED' | 'USD'>('AED');
  const [balance, setBalance] = useState(2500);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [username, setUsername] = useState('Play World User');
  const [newUsername, setNewUsername] = useState('');
  const [title, setTitle] = useState('');
  const [destination, setDestination] = useState('');
  const [date, setDate] = useState('');
  const [ticketType, setTicketType] = useState('Boarding Pass');
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [scanResult, setScanResult] = useState('');
  const [scanAccepted, setScanAccepted] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [loaded, setLoaded] = useState(false);

 useEffect(() => {
  async function loadData() {
    try {
      const saved = await AsyncStorage.getItem(STORAGE);

      if (saved) {
        const data = JSON.parse(saved);
        setCurrency(data.currency ?? 'AED');
        setBalance(data.balance ?? 2500);
        setTransactions(data.transactions ?? []);
        setUsername(data.username ?? 'Play World User');
      }

      const { data: onlineTickets, error } = await supabase
        .from('tickets')
        .select('ticket_id, ticket_type, title, destination, date');

      if (error) throw error;

      setTickets(
        (onlineTickets ?? []).map(t => ({
          id: t.ticket_id,
          type: t.ticket_type,
          title: t.title,
          destination: t.destination,
          date: t.date,
        }))
      );
    } catch (e) {
      console.log('Could not load data', e);
    }

    setLoaded(true);
  }

  loadData();
}, []);

  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(STORAGE, JSON.stringify({
      currency, balance, transactions, tickets, username,
    })).catch(e => console.log('Could not save data', e));
  }, [loaded, currency, balance, transactions, tickets, username]);

  const symbol = currency === 'AED' ? 'AED ' : '$';
  const money = (amount: number) => `${symbol}${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const addCredits = () => {
    const amount = 100;
    setBalance(old => old + amount);
    setTransactions(old => [{
      id: Date.now().toString(),
      label: 'Fictional wallet credits',
      amount,
      date: new Date().toLocaleDateString(),
    }, ...old]);
    Alert.alert('Credits added!', `${money(amount)} fictional credits added.`);
  };

   const createTicket = async () => {
  if (!title.trim() || !destination.trim() || !date.trim()) {
    Alert.alert('Missing details', 'Please fill in all fields.');
    return;
  }

  const ticket: Ticket = {
    id: Date.now().toString(),
    title: title.trim(),
    type: ticketType,
    destination: destination.trim(),
    date: date.trim(),
  };

  const { error } = await supabase.from('tickets').insert({
    ticket_id: ticket.id,
    ticket_type: ticket.type,
    title: ticket.title,
    destination: ticket.destination,
    date: ticket.date,
  });

  if (error) {
    Alert.alert('Error', error.message);
    return;
  }

  setTickets(old => [ticket, ...old]);
  setTitle('');
  setDestination('');
  setDate('');
  setSelectedTicket(ticket);
  setPage('TicketDetail');
};

  const ticketQR = (ticket: Ticket) =>
    `PLAYWORLD|${ticket.id}|${ticket.type}|${ticket.title}|${ticket.destination}|${ticket.date}`;

  const scanCode = async (data: string) => {
  if (scanned) return;

  setScanned(true);
  setScanResult(data);

  const parts = data.split('|');

  if (parts.length !== 6 || parts[0] !== 'PLAYWORLD') {
    setScanAccepted(false);
    setPage('ScanResult');
    return;
  }

  const { data: foundTicket, error } = await supabase
    .from('tickets')
    .select('ticket_id, ticket_type, title, destination, date')
    .eq('ticket_id', parts[1])
    .maybeSingle();

  if (error) {
    Alert.alert('Scan error', error.message);
    setScanned(false);
    return;
  }

  if (foundTicket) {
    const ticket: Ticket = {
      id: foundTicket.ticket_id,
      type: foundTicket.ticket_type,
      title: foundTicket.title,
      destination: foundTicket.destination,
      date: foundTicket.date,
    };

    setSelectedTicket(ticket);
    setScanAccepted(true);
  } else {
    setScanAccepted(false);
  }

  setPage('ScanResult');
};

  const deleteTicket = (id: string) => {
    Alert.alert('Delete ticket?', 'This fictional ticket will be removed from your collection.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: () => {
          setTickets(old => old.filter(t => t.id !== id));
          setSelectedTicket(null);
          setPage('Tickets');
        },
      },
    ]);
  };

  const go = (next: Page) => {
    setScanned(false);
    setPage(next);
  };

  const header = (heading: string, back = true) => (
    <View style={s.pageHeader}>
      {back && <Pressable onPress={() => go('Home')}><Text style={s.back}>‹ Back</Text></Pressable>}
      <Text style={s.heading}>{heading}</Text>
    </View>
  );

  const button = (label: string, action: () => void) => (
    <Pressable style={s.primaryButton} onPress={action}>
      <Text style={s.primaryText}>{label}</Text>
    </Pressable>
  );

  const navItems: { name: Page; icon: string; label: string }[] = [
    { name: 'Home', icon: '⌂', label: 'Home' },
    { name: 'Scanner', icon: '▦', label: 'Scan' },
    { name: 'Wallet', icon: '◈', label: 'Wallet' },
    { name: 'Tickets', icon: '▤', label: 'Tickets' },
    { name: 'Profile', icon: '◎', label: 'Profile' },
  ];

  return (
    <SafeAreaView style={s.safe}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg} />
      <View style={s.container}>
        <View style={s.header}>
          <Pressable onPress={() => go('Home')}>
            <Text style={s.logo}>PLAY<Text style={{ color: C.blue }}> WORLD</Text></Text>
            <Text style={s.tagline}>YOUR WORLD. YOUR EXPERIENCE.</Text>
          </Pressable>
          <Pressable style={s.avatar} onPress={() => go('Profile')}>
            <Text style={s.avatarText}>{username.charAt(0).toUpperCase()}</Text>
          </Pressable>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 22 }}>

          {page === 'Home' && <>
            <View style={s.welcome}>
              <Text style={s.muted}>WELCOME BACK, {username.toUpperCase()}</Text>
              <Text style={s.heading}>Your world awaits.</Text>
              <Text style={s.description}>Explore, create and experience a world without limits.</Text>
            </View>
            <View style={s.walletCard}>
              <Text style={s.walletLabel}>PLAY WORLD WALLET</Text>
              <Text style={s.balance}>{money(balance)}</Text>
              <Text style={s.walletNote}>FICTIONAL CURRENCY · NO REAL VALUE</Text>
              <Pressable style={s.whiteButton} onPress={() => go('Wallet')}>
                <Text style={s.whiteButtonText}>Open wallet →</Text>
              </Pressable>
            </View>
            <Text style={s.sectionTitle}>Explore Play World</Text>
            <View style={s.grid}>
              {[
                ['▦', 'QR Scanner', 'Discover experiences', 'Scanner'],
                ['◈', 'My Wallet', 'Your virtual money', 'Wallet'],
                ['✈', 'Airport', 'Fictional journeys', 'Tickets'],
                ['▤', 'My Tickets', 'Your saved passes', 'Tickets'],
                ['+', 'Create', 'Make something new', 'Create'],
                ['◎', 'Profile', 'Your Play World ID', 'Profile'],
              ].map(([icon, name, sub, target]) => (
                <Pressable key={name} style={s.feature} onPress={() => go(target as Page)}>
                  <View style={s.featureIcon}><Text style={s.featureIconText}>{icon}</Text></View>
                  <Text style={s.featureTitle}>{name}</Text>
                  <Text style={s.featureSubtitle}>{sub}</Text>
                </Pressable>
              ))}
            </View>
            <View style={s.infoCard}>
              <Text style={s.featureTitle}>✦ A world made by you</Text>
              <Text style={s.infoText}>Create fictional passes, explore digital experiences and build your own Play World.</Text>
            </View>
          </>}

          {page === 'Wallet' && <>
            {header('My Wallet')}
            <View style={s.walletCard}>
              <Text style={s.walletLabel}>AVAILABLE FICTIONAL BALANCE</Text>
              <Text style={s.balance}>{money(balance)}</Text>
              <Text style={s.walletNote}>NO REAL MONEY · NO REAL VALUE</Text>
            </View>
            <Text style={s.sectionTitle}>Choose currency</Text>
            <View style={s.row}>
              {(['AED', 'USD'] as const).map(c => (
                <Pressable key={c} onPress={() => setCurrency(c)}
                  style={[s.currencyButton, currency === c && s.currencySelected]}>
                  <Text style={[s.currencyText, currency === c && { color: C.white }]}>
                    {c === 'AED' ? '🇦🇪 AED' : '🇺🇸 USD'} {currency === c ? '✓' : ''}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={s.infoText}>Switching changes the fictional wallet denomination. It does not perform currency exchange.</Text>
            {button('+ Add 100 fictional credits', addCredits)}
            <Text style={s.sectionTitle}>Transaction history</Text>
            {transactions.length === 0 ? <View style={s.infoCard}><Text style={s.muted}>No transactions yet.</Text></View> :
              transactions.map(t => (
                <View key={t.id} style={s.listCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.featureTitle}>{t.label}</Text>
                    <Text style={s.muted}>{t.date}</Text>
                  </View>
                  <Text style={{ color: C.green, fontWeight: '800' }}>+{money(t.amount)}</Text>
                </View>
              ))}
          </>}

          {page === 'Scanner' && <>
            {header('QR Scanner')}
            <Text style={s.description}>Scan a Play World ticket QR code. External links are never opened.</Text>
            {!permission?.granted ? (
              <View style={s.infoCard}>
                <Text style={s.featureTitle}>Camera permission needed</Text>
                <Text style={s.infoText}>Allow camera access to scan Play World QR codes.</Text>
                {button('Enable camera', requestPermission)}
              </View>
            ) : (
              <View style={s.cameraFrame}>
                <CameraView
                  style={{ flex: 1 }}
                  facing="back"
                  barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                  onBarcodeScanned={scanned ? undefined : ({ data }) => scanCode(data)}
                />
                <View style={s.cameraOverlay}>
                  <View style={s.scanSquare} />
                  <Text style={s.cameraHint}>Place a Play World QR code inside the square</Text>
                </View>
              </View>
            )}
            <Text style={s.infoText}>Only codes created by this Play World app and saved in your ticket collection are accepted.</Text>
            {button('Scan again', () => setScanned(false))}
          </>}

          {page === 'ScanResult' && <>
            {header('Scan result')}
            <View style={s.resultCard}>
              <Text style={{ fontSize: 55, color: scanAccepted ? C.green : C.red }}>
                {scanAccepted ? '✓' : '✕'}
              </Text>
              <Text style={[s.heading, { color: scanAccepted ? C.green : C.red }]}>
                {scanAccepted ? 'ACCEPTED' : 'NOT ACCEPTED'}
              </Text>
              <Text style={s.description}>
                {scanAccepted
                  ? 'This is a recognized Play World ticket saved in your collection.'
                  : 'This QR code is not a recognized saved Play World ticket.'}
              </Text>
            </View>
            {scanAccepted && (() => {
              const parts = scanResult.split('|');
              const found = tickets.find(t => t.id === parts[1]);
              return found ? <Pressable style={s.listCard} onPress={() => { setSelectedTicket(found); go('TicketDetail'); }}>
                <View style={{ flex: 1 }}>
                  <Text style={s.featureTitle}>{found.title}</Text>
                  <Text style={s.muted}>{found.type} · {found.destination}</Text>
                </View>
                <Text style={{ color: C.blue }}>View →</Text>
              </Pressable> : null;
            })()}
            {button('Scan another code', () => go('Scanner'))}
          </>}

          {page === 'Tickets' && <>
            {header('My Tickets')}
            <Text style={s.description}>Your fictional experiences, all in one place.</Text>
            {button('+ Create a ticket', () => go('Create'))}
            {tickets.length === 0 ? <View style={s.infoCard}>
              <Text style={s.pageIcon}>✈</Text>
              <Text style={s.featureTitle}>No tickets yet</Text>
              <Text style={s.infoText}>Create your first fictional boarding pass or event ticket.</Text>
            </View> : tickets.map(ticket => (
              <Pressable key={ticket.id} style={s.listCard} onPress={() => { setSelectedTicket(ticket); go('TicketDetail'); }}>
                <View style={s.ticketMiniIcon}><Text style={{ color: C.blue, fontSize: 22 }}>{ticket.type === 'Boarding Pass' ? '✈' : '▤'}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.featureTitle}>{ticket.title}</Text>
                  <Text style={s.muted}>{ticket.type} · {ticket.destination}</Text>
                  <Text style={s.muted}>{ticket.date}</Text>
                </View>
                <Text style={{ color: C.blue }}>›</Text>
              </Pressable>
            ))}
            <Text style={s.infoText}>These are fictional creations and cannot be used for real travel or entry.</Text>
          </>}

          {page === 'Create' && <>
            {header('Create')}
            <Text style={s.description}>Design your own fictional Play World pass.</Text>
            <Text style={s.fieldLabel}>PASS TYPE</Text>
            <View style={s.row}>
              {['Boarding Pass', 'Event Ticket'].map(type => (
                <Pressable key={type} onPress={() => setTicketType(type)}
                  style={[s.currencyButton, { flex: 1 }, ticketType === type && s.currencySelected]}>
                  <Text style={[s.currencyText, ticketType === type && { color: C.white }]}>{type}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={s.fieldLabel}>TITLE</Text>
            <TextInput value={title} onChangeText={setTitle} placeholder="e.g. My Dubai Adventure" placeholderTextColor={C.muted} style={s.input} />
            <Text style={s.fieldLabel}>{ticketType === 'Boarding Pass' ? 'DESTINATION' : 'EVENT / LOCATION'}</Text>
            <TextInput value={destination} onChangeText={setDestination} placeholder="e.g. Tokyo" placeholderTextColor={C.muted} style={s.input} />
            <Text style={s.fieldLabel}>DATE</Text>
            <TextInput value={date} onChangeText={setDate} placeholder="e.g. 20 December 2026" placeholderTextColor={C.muted} style={s.input} />
            {button('Create and save pass', createTicket)}
            <Text style={s.infoText}>Fictional pass only. Not valid for real travel, events or entry.</Text>
          </>}

          {page === 'TicketDetail' && selectedTicket && <>
            {header('Your Pass')}
            <View style={s.passCard}>
              <Text style={s.walletLabel}>PLAY WORLD · FICTIONAL PASS</Text>
              <Text style={s.passTitle}>{selectedTicket.title}</Text>
              <Text style={s.muted}>{selectedTicket.type}</Text>
              <View style={s.separator} />
              <Text style={s.muted}>{selectedTicket.type === 'Boarding Pass' ? 'DESTINATION' : 'LOCATION'}</Text>
              <Text style={s.passDestination}>{selectedTicket.destination}</Text>
              <Text style={s.muted}>DATE</Text>
              <Text style={s.featureTitle}>{selectedTicket.date}</Text>
              <View style={s.separator} />
              <View style={s.qrBox}>
                <QRCode value={ticketQR(selectedTicket)} size={165} />
              </View>
              <Text style={s.qrCaption}>YOUR PLAY WORLD QR CODE</Text>
              <Text style={s.disclaimer}>FICTIONAL ONLY · NOT VALID FOR REAL-WORLD USE</Text>
            </View>
            {button('Delete ticket', () => deleteTicket(selectedTicket.id))}
          </>}

          {page === 'Profile' && <>
            {header('Your Profile')}
            <View style={s.profileCircle}><Text style={s.profileLetter}>{username.charAt(0).toUpperCase()}</Text></View>
            <Text style={s.fieldLabel}>USERNAME</Text>
            <TextInput value={newUsername} onChangeText={setNewUsername} placeholder={username} placeholderTextColor={C.muted} style={s.input} />
            {button('Save username', () => {
              if (!newUsername.trim()) {
                Alert.alert('Enter a username', 'Please type a username first.');
                return;
              }
              setUsername(newUsername.trim());
              setNewUsername('');
              Alert.alert('Profile updated', 'Your username has been saved.');
            })}
            <View style={s.infoCard}>
              <Text style={s.muted}>YOUR ACCOUNT ID</Text>
              <Text style={s.featureTitle}>PW-000001</Text>
              <Text style={s.infoText}>Your Play World profile is stored on this device.</Text>
            </View>
          </>}
        </ScrollView>

        <View style={s.bottomNav}>
          {navItems.map(item => (
            <Pressable key={item.name} style={s.navItem} onPress={() => go(item.name)}>
              <Text style={[s.navIcon, page === item.name && { color: C.blue }]}>{item.icon}</Text>
              <Text style={[s.navLabel, page === item.name && { color: C.blue }]}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  container: { flex: 1, paddingHorizontal: 19 },
  header: { height: 68, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  logo: { color: C.white, fontSize: 21, fontWeight: '900', letterSpacing: 1 },
  tagline: { color: C.muted, fontSize: 8, letterSpacing: 2, marginTop: 3 },
  avatar: { height: 41, width: 41, borderRadius: 14, backgroundColor: C.light, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: C.blue, fontSize: 19, fontWeight: '900' },
  welcome: { marginTop: 22, marginBottom: 22 },
  muted: { color: C.muted, fontSize: 11, letterSpacing: 0.5 },
  heading: { color: C.white, fontSize: 26, fontWeight: '800', marginTop: 8 },
  description: { color: C.muted, fontSize: 13, lineHeight: 21, marginTop: 8, marginBottom: 18 },
  walletCard: { backgroundColor: '#17366A', padding: 21, borderRadius: 21, marginVertical: 19, borderWidth: 1, borderColor: '#315A9A' },
  walletLabel: { color: '#B8D0FF', fontSize: 10, letterSpacing: 1.2 },
  balance: { color: C.white, fontSize: 31, fontWeight: '800', marginTop: 17 },
  walletNote: { color: '#B8D0FF', fontSize: 9, marginTop: 7, letterSpacing: 0.6 },
  whiteButton: { backgroundColor: C.white, alignSelf: 'flex-start', padding: 11, paddingHorizontal: 15, borderRadius: 10, marginTop: 18 },
  whiteButtonText: { color: '#17366A', fontWeight: '800', fontSize: 12 },
  sectionTitle: { color: C.white, fontSize: 17, fontWeight: '700', marginTop: 13, marginBottom: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 11, marginBottom: 19 },
  feature: { width: '48%', flexGrow: 1, minHeight: 132, backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.border, padding: 14 },
  featureIcon: { height: 37, width: 37, borderRadius: 11, backgroundColor: '#1C3152', alignItems: 'center', justifyContent: 'center', marginBottom: 11 },
  featureIconText: { color: '#78A9FF', fontSize: 21, fontWeight: 'bold' },
  featureTitle: { color: C.white, fontSize: 14, fontWeight: '700' },
  featureSubtitle: { color: C.muted, fontSize: 10, marginTop: 5 },
  infoCard: { backgroundColor: C.card, padding: 18, borderRadius: 16, borderWidth: 1, borderColor: C.border, marginVertical: 12 },
  infoText: { color: C.muted, fontSize: 12, lineHeight: 19, marginTop: 8, marginBottom: 9 },
  bottomNav: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: 12, paddingBottom: 7, borderTopWidth: 1, borderTopColor: C.border },
  navItem: { alignItems: 'center', flex: 1, gap: 4 },
  navIcon: { color: C.muted, fontSize: 21 },
  navLabel: { color: C.muted, fontSize: 9 },
  pageHeader: { paddingTop: 20, paddingBottom: 10 },
  back: { color: C.blue, fontSize: 14, fontWeight: '700', marginBottom: 10 },
  row: { flexDirection: 'row', gap: 10, marginVertical: 12 },
  currencyButton: { flex: 1, padding: 14, borderRadius: 12, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, alignItems: 'center' },
  currencySelected: { backgroundColor: '#20477F', borderColor: C.blue },
  currencyText: { color: C.muted, fontSize: 13, fontWeight: '700' },
  primaryButton: { backgroundColor: C.blue, padding: 16, borderRadius: 13, alignItems: 'center', marginVertical: 13 },
  primaryText: { color: C.white, fontWeight: '800', fontSize: 14 },
  listCard: { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 15, marginVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 12 },
  ticketMiniIcon: { width: 43, height: 43, borderRadius: 12, backgroundColor: C.light, alignItems: 'center', justifyContent: 'center' },
  fieldLabel: { color: C.muted, fontSize: 10, letterSpacing: 1.2, marginTop: 15, marginBottom: 8 },
  input: { backgroundColor: C.card, color: C.white, borderWidth: 1, borderColor: C.border, borderRadius: 12, padding: 15, fontSize: 14 },
  passCard: { backgroundColor: C.card, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: C.border, marginTop: 15, alignItems: 'flex-start' },
  passTitle: { color: C.white, fontSize: 24, fontWeight: '900', marginTop: 16, marginBottom: 5 },
  passDestination: { color: C.white, fontSize: 21, fontWeight: '800', marginTop: 5, marginBottom: 15 },
  separator: { height: 1, backgroundColor: C.border, width: '100%', marginVertical: 16 },
  qrBox: { backgroundColor: '#FFFFFF', alignSelf: 'center', padding: 13, borderRadius: 12, marginVertical: 12 },
  qrCaption: { color: C.muted, fontSize: 10, alignSelf: 'center', letterSpacing: 1 },
  disclaimer: { color: C.red, fontSize: 9, alignSelf: 'center', marginTop: 13, textAlign: 'center' },
  cameraFrame: { height: 390, overflow: 'hidden', borderRadius: 18, marginVertical: 15, backgroundColor: '#000' },
  cameraOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  scanSquare: { width: 220, height: 220, borderWidth: 3, borderColor: '#FFFFFF', borderRadius: 22 },
  cameraHint: { color: '#FFFFFF', backgroundColor: '#0009', padding: 9, marginTop: 18, borderRadius: 8, fontSize: 11 },
  resultCard: { alignItems: 'center', backgroundColor: C.card, borderRadius: 18, padding: 25, marginVertical: 20, width: '100%' },
  profileCircle: { width: 90, height: 90, borderRadius: 30, backgroundColor: '#1C3152', alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginVertical: 25 },
  profileLetter: { color: C.blue, fontSize: 40, fontWeight: '900' },
});
