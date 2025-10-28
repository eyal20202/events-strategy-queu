import React, { useEffect, useRef, useState } from 'react'
import { ThemeProvider, createTheme } from '@mui/material/styles'
import {
  Container, Typography, Box, Card, CardContent, Grid, Button, TextField,
  Select, MenuItem, FormControl, InputLabel, Chip, Avatar, Divider,
  List, ListItem, ListItemAvatar, ListItemText, ListItemButton,
  Dialog, DialogTitle, DialogContent, DialogActions, Alert, Snackbar
} from '@mui/material'
import {
  Event as EventIcon,
  Person as PersonIcon,
  AttachMoney as MoneyIcon,
  Timeline as TimelineIcon,
  BugReport as BugIcon,
  Refresh as RefreshIcon,
  Send as SendIcon,
  Speed as SpeedIcon
} from '@mui/icons-material'

const theme = createTheme({
  palette: {
    primary: {
      main: '#2196f3',
    },
    secondary: {
      main: '#ff9800',
    },
  },
})

export default function App(){
  const [mode, setMode] = useState('polling') // polling | sse | ws
  const [metrics, setMetrics] = useState({ total: 0, unique_customers: 0 })
  const [events, setEvents] = useState([])
  const [filteredEvents, setFilteredEvents] = useState([])
  const [eventFilter, setEventFilter] = useState('')
  const [customerFilter, setCustomerFilter] = useState('')
  const [eventTypeFilter, setEventTypeFilter] = useState('')
  const [showDetails, setShowDetails] = useState(false)
  const [selectedEvent, setSelectedEvent] = useState(null)
  const [form, setForm] = useState({
    event_type: 'purchase',
    customer_id: 'cust-1',
    amount: 10,
    transport: 'kafka' // kafka | rabbitmq
  })
  const [sending, setSending] = useState(false)
  const [debugMode, setDebugMode] = useState(false)
  const [debugInfo, setDebugInfo] = useState({})
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' })

  const poller = useRef(null)
  const sseRef = useRef(null)
  const wsRef = useRef(null)

  const fetchMetrics = async () => {
    try {
      const res = await fetch('/api/metrics')
      const data = await res.json()
      setMetrics(data)
    } catch (e) { /* ignore */ }
  }

  const fetchEvents = async () => {
    try {
      const res = await fetch('/api/events/recent')
      const data = await res.json()
      setEvents(data.events || [])
      setFilteredEvents(data.events || [])
    } catch (e) {
      console.error('Failed to fetch events:', e)
    }
  }

  const openDevTools = () => {
    if (window.chrome && window.chrome.devtools) {
      window.chrome.devtools.panels.openResource('App.jsx', 1)
    } else {
      console.log('Chrome DevTools not available')
      setDebugMode(!debugMode)
    }
  }

  const collectDebugInfo = async () => {
    const debugData = {
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
      url: window.location.href,
      metrics: metrics,
      eventsCount: events.length,
      filteredEventsCount: filteredEvents.length,
      currentFilters: {
        eventFilter,
        customerFilter,
        eventTypeFilter
      },
      formData: form,
      mode: mode,
      sending: sending || false,
      containerInfo: {
        isDocker: window.location.hostname.includes('localhost') || window.location.hostname.includes('127.0.0.1'),
        dockerNetwork: 'microserices'
      }
    }

    // Try to get system info
    try {
      const metricsRes = await fetch('/api/metrics')
      const eventsRes = await fetch('/api/events/recent')

      debugData.apiStatus = {
        metrics: metricsRes.status,
        events: eventsRes.status
      }

      if (metricsRes.ok) {
        debugData.apiData = {
          metrics: await metricsRes.json(),
          events: eventsRes.ok ? await eventsRes.json() : null
        }
      }
    } catch (e) {
      debugData.apiError = e.message
    }

    setDebugInfo(debugData)
    console.table(debugData)

    // Copy to clipboard for Docker debugging
    try {
      const dataStr = JSON.stringify(debugData, null, 2)
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(dataStr)
      }
      console.log('✅ Debug info copied to clipboard and logged to console')
    } catch (e) {
      console.log('❌ Could not copy to clipboard:', e.message)
    }

    return debugData
  }

  const testDockerConnectivity = async () => {
    console.log('🧪 Testing Docker connectivity...')

    const tests = [
      { name: 'Analytics Service', url: '/api/metrics' },
      { name: 'Events API', url: '/api/events/recent' },
      { name: 'SSE Endpoint', url: '/api/sse' },
      { name: 'WebSocket', url: '/api/ws' }
    ]

    for (const test of tests) {
      try {
        const start = Date.now()
        const response = await fetch(test.url)
        const duration = Date.now() - start

        console.log(`✅ ${test.name}: ${response.status} (${duration}ms)`)

        if (response.ok) {
          const data = await response.json()
          console.log(`   Data:`, data)
        }
      } catch (error) {
        console.error(`❌ ${test.name}: ${error.message}`)
      }
    }

    console.log('🏁 Docker connectivity test completed')
  }

  const filterEvents = () => {
    let filtered = events

    if (eventFilter) {
      filtered = filtered.filter(event =>
        event.event_id.toLowerCase().includes(eventFilter.toLowerCase()) ||
        event.event_type.toLowerCase().includes(eventFilter.toLowerCase())
      )
    }

    if (customerFilter) {
      filtered = filtered.filter(event =>
        event.customer_id.toLowerCase().includes(customerFilter.toLowerCase())
      )
    }

    if (eventTypeFilter) {
      filtered = filtered.filter(event => event.event_type === eventTypeFilter)
    }

    setFilteredEvents(filtered)
  }

  useEffect(() => {
    filterEvents()
  }, [events, eventFilter, customerFilter, eventTypeFilter])

  const startPolling = () => {
    stopAll()
    poller.current = setInterval(() => {
      fetchMetrics()
      fetchEvents()
    }, 1000)
  }

  const startSSE = () => {
    stopAll()
    const es = new EventSource('/sse')
    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data)
        setMetrics(data)
      } catch {}
    }
    sseRef.current = es
  }

  const startWS = () => {
    stopAll()
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws'
    const ws = new WebSocket(`${proto}://${window.location.host}/ws`)
    ws.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data)
        setMetrics(data)
      } catch {}
    }
    wsRef.current = ws
  }

  const stopAll = () => {
    if (poller.current) { clearInterval(poller.current); poller.current = null }
    if (sseRef.current) { sseRef.current.close(); sseRef.current = null }
    if (wsRef.current) { wsRef.current.close(); wsRef.current = null }
  }

  useEffect(() => {
    // initial load
    fetchMetrics()
    fetchEvents()
    return stopAll
  }, [])

  useEffect(() => {
    if (mode === 'polling') startPolling()
    if (mode === 'sse') startSSE()
    if (mode === 'ws') startWS()
  }, [mode])

  const updateField = (k, v) => setForm(prev => ({ ...prev, [k]: v }))

  const sendOne = async () => {
    setSending(true)
    try {
      const res = await fetch('/producer/produce', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event_type: form.event_type,
          customer_id: form.customer_id,
          amount: Number(form.amount),
          transport: form.transport
        })
      })
      const result = await res.json()
      setSnackbar({
        open: true,
        message: `✅ אירוע נשלח בהצלחה! ID: ${result.id}`,
        severity: 'success'
      })
    } catch (e) {
      setSnackbar({
        open: true,
        message: `❌ שגיאה בשליחת האירוע: ${e.message}`,
        severity: 'error'
      })
    } finally { setSending(false) }
  }

  const sendBurst = async (count = 20) => {
    setSending(true)
    try {
      const jobs = Array.from({ length: count }, () => sendOne())
      await Promise.allSettled(jobs)
    } finally { setSending(false) }
  }

  const startLoad = async (rate = 5, seconds = 30) => {
    setSending(true)
    try {
      for (let i = 0; i < rate * seconds; i++) {
        // randomize slight variations
        const cust = `cust-${Math.floor(Math.random()*1000)+1}`
        const amt = Math.round((Number(form.amount) + (Math.random()*10-5)) * 100) / 100
        fetch('/producer/produce', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event_type: form.event_type,
            customer_id: cust,
            amount: amt,
            transport: form.transport
          })
        }).catch(()=>{})
        await new Promise(r => setTimeout(r, 1000 / rate))
      }
    } finally { setSending(false) }
  }

  return (
    <ThemeProvider theme={theme}>
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Typography variant="h3" component="h1" gutterBottom align="center" color="primary">
          🚀 מערכת מיקרוסרוויס - דאשבורד בזמן אמת
        </Typography>

        <Box sx={{ mb: 4 }}>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={6}>
              <Button
                variant={mode === 'polling' ? 'contained' : 'outlined'}
                onClick={() => setMode('polling')}
                startIcon={<TimelineIcon />}
                sx={{ mr: 1 }}
              >
                Polling
              </Button>
              <Button
                variant={mode === 'sse' ? 'contained' : 'outlined'}
                onClick={() => setMode('sse')}
                startIcon={<SpeedIcon />}
                sx={{ mr: 1 }}
              >
                SSE
              </Button>
              <Button
                variant={mode === 'ws' ? 'contained' : 'outlined'}
                onClick={() => setMode('ws')}
                startIcon={<SpeedIcon />}
                sx={{ mr: 1 }}
              >
                WebSocket
              </Button>
            </Grid>
            <Grid item xs={12} md={6}>
              <Button
                variant="outlined"
                onClick={() => setDebugMode(!debugMode)}
                startIcon={<BugIcon />}
                color="secondary"
              >
                🔧 Debug Panel
              </Button>
            </Grid>
          </Grid>
        </Box>

        <Grid container spacing={3}>
          {/* Metrics Cards */}
          <Grid item xs={12} md={4}>
            <Card elevation={3}>
              <CardContent>
                <Box display="flex" alignItems="center" mb={2}>
                  <Avatar sx={{ bgcolor: 'primary.main', mr: 2 }}>
                    <EventIcon />
                  </Avatar>
                  <Typography variant="h6">סה״כ אירועים</Typography>
                </Box>
                <Typography variant="h3" color="primary.main">
                  {metrics.total}
                </Typography>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} md={4}>
            <Card elevation={3}>
              <CardContent>
                <Box display="flex" alignItems="center" mb={2}>
                  <Avatar sx={{ bgcolor: 'secondary.main', mr: 2 }}>
                    <PersonIcon />
                  </Avatar>
                  <Typography variant="h6">לקוחות ייחודיים</Typography>
                </Box>
                <Typography variant="h3" color="secondary.main">
                  {metrics.unique_customers}
                </Typography>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} md={4}>
            <Card elevation={3}>
              <CardContent>
                <Box display="flex" alignItems="center" mb={2}>
                  <Avatar sx={{ bgcolor: 'success.main', mr: 2 }}>
                    <MoneyIcon />
                  </Avatar>
                  <Typography variant="h6">מצב מערכת</Typography>
                </Box>
                <Chip
                  label={mode.toUpperCase()}
                  color="success"
                  variant="outlined"
                  sx={{ fontSize: '1rem', py: 1 }}
                />
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        {/* Events Section */}
        <Grid item xs={12}>
          <Card elevation={3}>
            <CardContent>
              <Box display="flex" alignItems="center" mb={3}>
                <EventIcon sx={{ mr: 2, color: 'primary.main' }} />
                <Typography variant="h5">אירועים אחרונים ({filteredEvents.length})</Typography>
              </Box>

              {/* Filters */}
              <Grid container spacing={2} sx={{ mb: 3 }}>
                <Grid item xs={12} md={4}>
                  <TextField
                    fullWidth
                    placeholder="חיפוש אירועים..."
                    value={eventFilter}
                    onChange={e => setEventFilter(e.target.value)}
                    variant="outlined"
                  />
                </Grid>
                <Grid item xs={12} md={4}>
                  <TextField
                    fullWidth
                    placeholder="סינון לפי לקוח..."
                    value={customerFilter}
                    onChange={e => setCustomerFilter(e.target.value)}
                    variant="outlined"
                  />
                </Grid>
                <Grid item xs={12} md={4}>
                  <FormControl fullWidth variant="outlined">
                    <InputLabel>סוג אירוע</InputLabel>
                    <Select
                      value={eventTypeFilter}
                      onChange={e => setEventTypeFilter(e.target.value)}
                      label="סוג אירוע"
                    >
                      <MenuItem value="">הכל</MenuItem>
                      <MenuItem value="purchase">רכישה</MenuItem>
                      <MenuItem value="refund">החזר</MenuItem>
                      <MenuItem value="signup">הרשמה</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
              </Grid>

              {/* Events List */}
              <List sx={{ maxHeight: '400px', overflow: 'auto' }}>
                {filteredEvents.length === 0 ? (
                  <Typography variant="body1" sx={{ textAlign: 'center', py: 4, color: 'text.secondary' }}>
                    אין אירועים להצגה
                  </Typography>
                ) : (
                  filteredEvents.map((event, idx) => (
                    <ListItemButton
                      key={event.event_id || idx}
                      onClick={() => {
                        setSelectedEvent(event)
                        setShowDetails(true)
                      }}
                      sx={{
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: 1,
                        mb: 1,
                        '&:hover': {
                          backgroundColor: 'action.hover',
                        }
                      }}
                    >
                      <ListItemAvatar>
                        <Avatar sx={{ bgcolor: event.event_type === 'purchase' ? 'success.main' : 'primary.main' }}>
                          {event.event_type === 'purchase' ? <MoneyIcon /> : <EventIcon />}
                        </Avatar>
                      </ListItemAvatar>
                      <ListItemText
                        primary={
                          <Box display="flex" justifyContent="space-between" alignItems="center">
                            <Typography variant="subtitle1" fontWeight="bold">
                              {event.event_type === 'purchase' ? '🛒 רכישה' : '📋 אירוע'} - {event.customer_id}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              {event.amount ? `₪${event.amount}` : ''} • {new Date(event.ts * 1000).toLocaleTimeString('he-IL')}
                            </Typography>
                          </Box>
                        }
                        secondary={
                          <Typography variant="body2" color="text.secondary">
                            ID: {event.event_id?.substring(0, 8)}...
                          </Typography>
                        }
                      />
                    </ListItemButton>
                  ))
                )}
              </List>
            </CardContent>
          </Card>
        </Grid>

        {/* Event Creation Form */}
        <Grid item xs={12} md={6}>
          <Card elevation={3}>
            <CardContent>
              <Box display="flex" alignItems="center" mb={3}>
                <SendIcon sx={{ mr: 2, color: 'primary.main' }} />
                <Typography variant="h5">יצירת אירועים</Typography>
              </Box>

              <Grid container spacing={2}>
                <Grid item xs={12} sm={6}>
                  <FormControl fullWidth>
                    <InputLabel>סוג אירוע</InputLabel>
                    <Select
                      value={form.event_type}
                      onChange={e => updateField('event_type', e.target.value)}
                      label="סוג אירוע"
                    >
                      <MenuItem value="purchase">🛒 רכישה</MenuItem>
                      <MenuItem value="refund">💸 החזר</MenuItem>
                      <MenuItem value="signup">📝 הרשמה</MenuItem>
                      <MenuItem value="login">🔑 התחברות</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>

                <Grid item xs={12} sm={6}>
                  <TextField
                    fullWidth
                    label="מזהה לקוח"
                    value={form.customer_id}
                    onChange={e => updateField('customer_id', e.target.value)}
                    variant="outlined"
                  />
                </Grid>

                <Grid item xs={12} sm={6}>
                  <TextField
                    fullWidth
                    label="סכום"
                    type="number"
                    value={form.amount}
                    onChange={e => updateField('amount', e.target.value)}
                    variant="outlined"
                    InputProps={{
                      startAdornment: <Typography variant="body2" sx={{ mr: 1 }}>₪</Typography>
                    }}
                  />
                </Grid>

                <Grid item xs={12} sm={6}>
                  <FormControl fullWidth>
                    <InputLabel>תחבורה</InputLabel>
                    <Select
                      value={form.transport}
                      onChange={e => updateField('transport', e.target.value)}
                      label="תחבורה"
                    >
                      <MenuItem value="kafka">📨 Kafka</MenuItem>
                      <MenuItem value="rabbitmq">🐰 RabbitMQ</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>

                <Grid item xs={12}>
                  <Box display="flex" gap={2}>
                    <Button
                      variant="contained"
                      onClick={sendOne}
                      disabled={sending}
                      startIcon={<SendIcon />}
                      fullWidth
                    >
                      {sending ? 'שולח...' : 'שלח אירוע אחד'}
                    </Button>
                    <Button
                      variant="outlined"
                      onClick={() => sendBurst(50)}
                      disabled={sending}
                      fullWidth
                    >
                      שלח 50 אירועים
                    </Button>
                  </Box>
                </Grid>

                <Grid item xs={12}>
                  <Button
                    variant="contained"
                    color="secondary"
                    onClick={() => startLoad(10, 30)}
                    disabled={sending}
                    fullWidth
                    size="large"
                  >
                    🚀 הפעל עומס (10 אירועים לשנייה למשך 30 שניות)
                  </Button>
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        </Grid>

      {/* Debug Panel */}
      {debugMode && (
        <Card elevation={3} sx={{ mt: 3 }}>
          <CardContent>
            <Box display="flex" alignItems="center" mb={3}>
              <BugIcon sx={{ mr: 2, color: 'warning.main' }} />
              <Typography variant="h5">🔧 Debug Panel</Typography>
            </Box>
            <Grid container spacing={3}>
              <Grid item xs={12} md={6}>
                <Typography variant="h6" gutterBottom>מצב נוכחי</Typography>
                <Box component="pre" sx={{
                  backgroundColor: 'grey.100',
                  p: 2,
                  borderRadius: 1,
                  overflow: 'auto',
                  fontSize: '0.8rem'
                }}>
                  {JSON.stringify({
                    mode,
                    metrics,
                    eventsCount: events.length,
                    filteredEventsCount: filteredEvents.length,
                    filters: { eventFilter, customerFilter, eventTypeFilter },
                    form,
                    sending: sending || false,
                    dockerInfo: {
                      isDocker: window.location.hostname.includes('localhost') || window.location.hostname.includes('127.0.0.1'),
                      network: 'microserices',
                      services: ['redis', 'kafka', 'rabbitmq', 'analytics-service', 'ui-service', 'react-ui']
                    }
                  }, null, 2)}
                </Box>
              </Grid>
              <Grid item xs={12} md={6}>
                <Typography variant="h6" gutterBottom>פעולות דיבוג</Typography>
                <Box display="flex" flexDirection="column" gap={1}>
                  <Button
                    variant="outlined"
                    onClick={() => console.log('Events:', events)}
                    size="small"
                  >
                    Log Events to Console
                  </Button>
                  <Button
                    variant="outlined"
                    onClick={() => console.log('Filtered Events:', filteredEvents)}
                    size="small"
                  >
                    Log Filtered Events
                  </Button>
                  <Button
                    variant="outlined"
                    onClick={() => console.log('Metrics:', metrics)}
                    size="small"
                  >
                    Log Metrics
                  </Button>
                  <Button
                    variant="outlined"
                    onClick={() => console.log('Form Data:', form)}
                    size="small"
                  >
                    Log Form Data
                  </Button>
                  <Button
                    variant="outlined"
                    color="info"
                    onClick={testDockerConnectivity}
                    size="small"
                  >
                    🐳 Test Docker Connectivity
                  </Button>
                  <Button
                    variant="outlined"
                    color="success"
                    onClick={() => {
                      const dataStr = JSON.stringify(debugInfo, null, 2)
                      navigator.clipboard.writeText(dataStr)
                      setSnackbar({
                        open: true,
                        message: 'מידע דיבוג הועתק ללוח!',
                        severity: 'success'
                      })
                    }}
                    size="small"
                  >
                    📋 העתק מידע דיבוג
                  </Button>
                </Box>
              </Grid>
            </Grid>
            <Box mt={2}>
              <Button
                variant="contained"
                color="error"
                onClick={() => setDebugMode(false)}
              >
                ❌ סגור Debug Panel
              </Button>
            </Box>
          </CardContent>
        </Card>
      )}

      {/* Event Details Dialog */}
      <Dialog
        open={showDetails}
        onClose={() => setShowDetails(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          <Box display="flex" alignItems="center">
            <EventIcon sx={{ mr: 2 }} />
            פרטי אירוע
          </Box>
        </DialogTitle>
        <DialogContent>
          {selectedEvent && (
            <Grid container spacing={3}>
              <Grid item xs={12} sm={6}>
                <Typography variant="subtitle1" fontWeight="bold">מזהה אירוע</Typography>
                <Box sx={{
                  p: 2,
                  bgcolor: 'grey.100',
                  borderRadius: 1,
                  fontFamily: 'monospace'
                }}>
                  {selectedEvent.event_id}
                </Box>
              </Grid>

              <Grid item xs={12} sm={6}>
                <Typography variant="subtitle1" fontWeight="bold">סוג אירוע</Typography>
                <Chip
                  label={selectedEvent.event_type === 'purchase' ? '🛒 רכישה' : '📋 אירוע'}
                  color={selectedEvent.event_type === 'purchase' ? 'success' : 'primary'}
                  variant="outlined"
                  size="large"
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Typography variant="subtitle1" fontWeight="bold">מזהה לקוח</Typography>
                <Typography variant="body1">{selectedEvent.customer_id}</Typography>
              </Grid>

              {selectedEvent.amount && (
                <Grid item xs={12} sm={6}>
                  <Typography variant="subtitle1" fontWeight="bold">סכום</Typography>
                  <Typography variant="h5" color="success.main">
                    ₪{selectedEvent.amount}
                  </Typography>
                </Grid>
              )}

              <Grid item xs={12}>
                <Typography variant="subtitle1" fontWeight="bold">זמן יצירה</Typography>
                <Typography variant="body1">
                  {new Date(selectedEvent.ts * 1000).toLocaleString('he-IL')}
                </Typography>
              </Grid>

              {selectedEvent.metadata && Object.keys(selectedEvent.metadata).length > 0 && (
                <Grid item xs={12}>
                  <Typography variant="subtitle1" fontWeight="bold">מידע נוסף</Typography>
                  <Box component="pre" sx={{
                    backgroundColor: 'grey.50',
                    p: 2,
                    borderRadius: 1,
                    overflowX: 'auto',
                    fontSize: '0.9rem'
                  }}>
                    {JSON.stringify(selectedEvent.metadata, null, 2)}
                  </Box>
                </Grid>
              )}
            </Grid>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowDetails(false)}>סגור</Button>
        </DialogActions>
      </Dialog>

      {/* Snackbar for notifications */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
      >
        <Alert
          onClose={() => setSnackbar({ ...snackbar, open: false })}
          severity={snackbar.severity}
          sx={{ width: '100%' }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Container>
    </ThemeProvider>
  )
}
