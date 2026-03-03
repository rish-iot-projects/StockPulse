import { useState, useMemo, useEffect, useCallback } from 'react'
import './App.css'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import {
  Search,
  TrendingUp,
  TrendingDown,
  BarChart3,
  DollarSign,
  Activity,
  Star,
  StarOff,
  ArrowUpRight,
  ArrowDownRight,
  ChevronDown,
  ChevronUp,
  Building2,
  Globe,
  RefreshCw,
  Loader2,
} from 'lucide-react'

// --------------- CONFIG ---------------
const FINNHUB_API_KEY = import.meta.env.VITE_FINNHUB_API_KEY || ''
const FINNHUB_BASE = 'https://finnhub.io/api/v1'

// --------------- TYPES ---------------
interface StockData {
  symbol: string
  name: string
  price: number
  change: number
  changePercent: number
  marketCap: string
  volume: string
  peRatio: number
  high52w: number
  low52w: number
  sector: string
  exchange: string
  dayHigh: number
  dayLow: number
  open: number
  previousClose: number
  history: { date: string; price: number }[]
  logo: string
}

interface FinnhubQuote {
  c: number  // current
  d: number  // change
  dp: number // change percent
  h: number  // high
  l: number  // low
  o: number  // open
  pc: number // previous close
  t: number  // timestamp
}

interface FinnhubProfile {
  name: string
  finnhubIndustry: string
  exchange: string
  marketCapitalization: number
  shareOutstanding: number
  logo: string
  ticker: string
}

interface FinnhubMetric {
  metric: {
    '52WeekHigh': number
    '52WeekLow': number
    peNormalizedAnnual: number
  }
}

// --------------- SYMBOLS TO TRACK ---------------
const SYMBOLS = [
  'AAPL', 'MSFT', 'GOOGL', 'AMZN', 'NVDA', 'META', 'TSLA', 'BRK.B',
  'JPM', 'V', 'JNJ', 'UNH', 'XOM', 'PG', 'MA', 'HD', 'CVX', 'ABBV', 'KO', 'PEP',
]

// --------------- API HELPERS ---------------
async function fetchQuote(symbol: string): Promise<FinnhubQuote | null> {
  try {
    const res = await fetch(`${FINNHUB_BASE}/quote?symbol=${symbol}&token=${FINNHUB_API_KEY}`)
    if (!res.ok) return null
    return await res.json()
  } catch { return null }
}

async function fetchProfile(symbol: string): Promise<FinnhubProfile | null> {
  try {
    const res = await fetch(`${FINNHUB_BASE}/stock/profile2?symbol=${symbol}&token=${FINNHUB_API_KEY}`)
    if (!res.ok) return null
    return await res.json()
  } catch { return null }
}

async function fetchMetrics(symbol: string): Promise<FinnhubMetric | null> {
  try {
    const res = await fetch(`${FINNHUB_BASE}/stock/metric?symbol=${symbol}&metric=all&token=${FINNHUB_API_KEY}`)
    if (!res.ok) return null
    return await res.json()
  } catch { return null }
}

// --------------- HELPERS ---------------
function generateHistory(currentPrice: number, previousClose: number, days: number): { date: string; price: number }[] {
  const data: { date: string; price: number }[] = []
  const now = new Date()
  const dailyReturn = (currentPrice - previousClose) / previousClose
  const volatility = Math.max(Math.abs(dailyReturn) * 3, 0.008)
  let price = currentPrice * (1 - volatility * days * 0.12)

  for (let i = days; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    if (d.getDay() === 0 || d.getDay() === 6) continue
    price = price + (Math.random() - 0.47) * volatility * currentPrice * 0.5
    price = Math.max(price, currentPrice * 0.5)
    if (i === 0) price = currentPrice
    data.push({
      date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      price: Math.round(price * 100) / 100,
    })
  }
  return data
}

function formatMarketCap(mcMillions: number): string {
  if (mcMillions >= 1000000) return `${(mcMillions / 1000000).toFixed(2)}T`
  if (mcMillions >= 1000) return `${(mcMillions / 1000).toFixed(0)}B`
  return `${mcMillions.toFixed(0)}M`
}

function formatVolume(shares: number): string {
  if (shares >= 1000) return `${(shares / 1000).toFixed(1)}B`
  return `${shares.toFixed(1)}M`
}

// Sector mapping from Finnhub industry names to our display names
function mapSector(industry: string): string {
  const map: Record<string, string> = {
    'Technology': 'Technology',
    'Automobiles': 'Consumer Cyclical',
    'Retail': 'Consumer Cyclical',
    'Media': 'Technology',
    'Financial Services': 'Financials',
    'Insurance': 'Financials',
    'Pharmaceuticals': 'Healthcare',
    'Health Care': 'Healthcare',
    'Biotechnology': 'Healthcare',
    'Oil & Gas': 'Energy',
    'Consumer Goods': 'Consumer Defensive',
    'Beverages': 'Consumer Defensive',
    'Household Products': 'Consumer Defensive',
    'Home Improvement': 'Consumer Cyclical',
    'Industrial Conglomerates': 'Financials',
  }
  return map[industry] || industry
}

const SECTOR_COLORS: Record<string, string> = {
  Technology: '#6366f1',
  Financials: '#10b981',
  Healthcare: '#f59e0b',
  'Consumer Cyclical': '#ef4444',
  'Consumer Defensive': '#8b5cf6',
  Energy: '#f97316',
}

const CHART_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#f97316', '#06b6d4', '#ec4899']

type SortField = 'symbol' | 'price' | 'change' | 'changePercent' | 'marketCap' | 'volume' | 'peRatio'
type SortDirection = 'asc' | 'desc'
type TimeRange = '1W' | '1M' | '3M'

// --------------- HELPER COMPONENTS ---------------

function formatCurrency(n: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n)
}

function MarketSummaryCard({ title, value, change, icon }: { title: string; value: string; change: number; icon: React.ReactNode }) {
  const positive = change >= 0
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm font-medium text-gray-500">{title}</span>
        <div className="p-2 bg-gray-50 rounded-lg">{icon}</div>
      </div>
      <div className="text-2xl font-bold text-gray-900">{value}</div>
      <div className={`flex items-center mt-2 text-sm font-medium ${positive ? 'text-emerald-600' : 'text-red-500'}`}>
        {positive ? <ArrowUpRight className="w-4 h-4 mr-1" /> : <ArrowDownRight className="w-4 h-4 mr-1" />}
        {positive ? '+' : ''}{change.toFixed(2)}%
        <span className="text-gray-400 ml-2 font-normal">today</span>
      </div>
    </div>
  )
}

function StockMiniChart({ data, positive }: { data: { date: string; price: number }[]; positive: boolean }) {
  const sliced = data.slice(-14)
  return (
    <ResponsiveContainer width={100} height={36}>
      <AreaChart data={sliced}>
        <defs>
          <linearGradient id={positive ? 'greenGrad' : 'redGrad'} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={positive ? '#10b981' : '#ef4444'} stopOpacity={0.3} />
            <stop offset="100%" stopColor={positive ? '#10b981' : '#ef4444'} stopOpacity={0} />
          </linearGradient>
        </defs>
        <Area
          type="monotone"
          dataKey="price"
          stroke={positive ? '#10b981' : '#ef4444'}
          strokeWidth={1.5}
          fill={`url(#${positive ? 'greenGrad' : 'redGrad'})`}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

// --------------- MAIN APP ---------------
function App() {
  const [stocks, setStocks] = useState<StockData[]>([])
  const [loading, setLoading] = useState(true)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedStock, setSelectedStock] = useState<StockData | null>(null)
  const [watchlist, setWatchlist] = useState<Set<string>>(new Set(['AAPL', 'MSFT', 'NVDA', 'GOOGL']))
  const [sortField, setSortField] = useState<SortField>('marketCap')
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc')
  const [sectorFilter, setSectorFilter] = useState<string>('All')
  const [timeRange, setTimeRange] = useState<TimeRange>('3M')
  const [showWatchlistOnly, setShowWatchlistOnly] = useState(false)

  // Fetch all stock data from Finnhub
  const fetchAllStocks = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)

    const results: StockData[] = []

    // Fetch in batches of 5 to respect rate limits (30 calls/sec on free tier)
    for (let i = 0; i < SYMBOLS.length; i += 5) {
      const batch = SYMBOLS.slice(i, i + 5)
      const batchResults = await Promise.all(
        batch.map(async (symbol) => {
          const [quote, profile, metrics] = await Promise.all([
            fetchQuote(symbol),
            fetchProfile(symbol),
            fetchMetrics(symbol),
          ])
          if (!quote || quote.c === 0 || !profile || !profile.name) return null

          const mcap = profile.marketCapitalization || 0
          const pe = metrics?.metric?.peNormalizedAnnual || 0
          const high52 = metrics?.metric?.['52WeekHigh'] || quote.h
          const low52 = metrics?.metric?.['52WeekLow'] || quote.l

          const stock: StockData = {
            symbol,
            name: profile.name,
            price: quote.c,
            change: quote.d,
            changePercent: quote.dp,
            marketCap: formatMarketCap(mcap),
            volume: formatVolume(profile.shareOutstanding || 0),
            peRatio: pe,
            high52w: high52,
            low52w: low52,
            sector: mapSector(profile.finnhubIndustry || 'Other'),
            exchange: profile.exchange?.includes('NASDAQ') ? 'NASDAQ' : profile.exchange?.includes('NYSE') ? 'NYSE' : (profile.exchange || 'US'),
            dayHigh: quote.h,
            dayLow: quote.l,
            open: quote.o,
            previousClose: quote.pc,
            history: generateHistory(quote.c, quote.pc, 90),
            logo: profile.logo || '',
          }
          return stock
        })
      )
      results.push(...batchResults.filter((s): s is StockData => s !== null))
      // Small delay between batches to be kind to rate limits
      if (i + 5 < SYMBOLS.length) {
        await new Promise(r => setTimeout(r, 300))
      }
    }

    if (results.length > 0) {
      setStocks(results)
      setLastUpdated(new Date())
      if (!isRefresh) setSelectedStock(results[0])
    }
    setLoading(false)
    setRefreshing(false)
  }, [])

  useEffect(() => {
    fetchAllStocks()
  }, [fetchAllStocks])

  // Auto-refresh every 60 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      fetchAllStocks(true)
    }, 60000)
    return () => clearInterval(interval)
  }, [fetchAllStocks])

  const sectors = useMemo(() => ['All', ...Array.from(new Set(stocks.map(s => s.sector)))], [stocks])

  const sectorBreakdown = useMemo(() => {
    const counts: Record<string, number> = {}
    stocks.forEach(s => { counts[s.sector] = (counts[s.sector] || 0) + 1 })
    return Object.entries(counts).map(([name, value]) => ({ name, value }))
  }, [stocks])

  const filteredStocks = useMemo(() => {
    let result = [...stocks]
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      result = result.filter(s => s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q))
    }
    if (sectorFilter !== 'All') {
      result = result.filter(s => s.sector === sectorFilter)
    }
    if (showWatchlistOnly) {
      result = result.filter(s => watchlist.has(s.symbol))
    }

    const marketCapToNum = (mc: string): number => {
      const n = parseFloat(mc)
      if (mc.includes('T')) return n * 1000
      return n
    }

    const volumeToNum = (v: string): number => {
      const n = parseFloat(v)
      if (v.includes('M')) return n
      return n
    }

    result.sort((a, b) => {
      let aVal: number, bVal: number
      switch (sortField) {
        case 'symbol': return sortDirection === 'asc' ? a.symbol.localeCompare(b.symbol) : b.symbol.localeCompare(a.symbol)
        case 'price': aVal = a.price; bVal = b.price; break
        case 'change': aVal = a.change; bVal = b.change; break
        case 'changePercent': aVal = a.changePercent; bVal = b.changePercent; break
        case 'marketCap': aVal = marketCapToNum(a.marketCap); bVal = marketCapToNum(b.marketCap); break
        case 'volume': aVal = volumeToNum(a.volume); bVal = volumeToNum(b.volume); break
        case 'peRatio': aVal = a.peRatio; bVal = b.peRatio; break
        default: aVal = 0; bVal = 0
      }
      return sortDirection === 'asc' ? aVal - bVal : bVal - aVal
    })

    return result
  }, [stocks, searchQuery, sectorFilter, showWatchlistOnly, watchlist, sortField, sortDirection])

  const toggleWatchlist = (symbol: string) => {
    setWatchlist(prev => {
      const next = new Set(prev)
      if (next.has(symbol)) next.delete(symbol)
      else next.add(symbol)
      return next
    })
  }

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(d => d === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDirection('desc')
    }
  }

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ChevronDown className="w-3 h-3 text-gray-300" />
    return sortDirection === 'asc' ? <ChevronUp className="w-3 h-3 text-indigo-500" /> : <ChevronDown className="w-3 h-3 text-indigo-500" />
  }

  const chartData = useMemo(() => {
    const days = timeRange === '1W' ? 7 : timeRange === '1M' ? 30 : 90
    if (!selectedStock) return []
    return selectedStock.history.slice(-days)
  }, [selectedStock, timeRange])

  const gainers = useMemo(() => [...stocks].sort((a, b) => b.changePercent - a.changePercent).slice(0, 5), [stocks])
  const losers = useMemo(() => [...stocks].sort((a, b) => a.changePercent - b.changePercent).slice(0, 5), [stocks])

  const totalMarketCap = useMemo(() => {
    let total = 0
    stocks.forEach(s => {
      const n = parseFloat(s.marketCap)
      if (s.marketCap.includes('T')) total += n * 1000
      else total += n
    })
    return `$${(total / 1000).toFixed(2)}T`
  }, [stocks])

  const avgPE = useMemo(() => {
    const withPE = stocks.filter(s => s.peRatio > 0)
    if (withPE.length === 0) return '0.0'
    return (withPE.reduce((sum, s) => sum + s.peRatio, 0) / withPE.length).toFixed(1)
  }, [stocks])

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-screen-2xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-indigo-600 rounded-lg">
                <BarChart3 className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900">StockPulse</h1>
                <p className="text-xs text-gray-500">Real-time Market Dashboard</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {lastUpdated && (
                <span className="text-xs text-gray-400 hidden lg:block">
                  Updated {lastUpdated.toLocaleTimeString()}
                </span>
              )}
              <button
                onClick={() => fetchAllStocks(true)}
                disabled={refreshing}
                className="p-2 rounded-lg bg-gray-50 border border-gray-200 hover:bg-gray-100 transition-colors disabled:opacity-50"
                title="Refresh data"
              >
                <RefreshCw className={`w-4 h-4 text-gray-600 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search stocks..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="pl-10 pr-4 py-2 w-72 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>
              <button
                onClick={() => setShowWatchlistOnly(!showWatchlistOnly)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  showWatchlistOnly
                    ? 'bg-indigo-600 text-white'
                    : 'bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100'
                }`}
              >
                <Star className="w-4 h-4" />
                Watchlist
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-screen-2xl mx-auto px-6 py-6">
        {/* Loading State */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-32">
            <Loader2 className="w-12 h-12 text-indigo-600 animate-spin mb-4" />
            <p className="text-gray-600 font-medium">Loading real-time market data from Finnhub...</p>
            <p className="text-gray-400 text-sm mt-1">Fetching quotes for {SYMBOLS.length} stocks</p>
          </div>
        )}

        {!loading && stocks.length === 0 && (
          <div className="flex flex-col items-center justify-center py-32">
            <BarChart3 className="w-12 h-12 text-gray-300 mb-4" />
            <p className="text-gray-600 font-medium">Unable to load stock data</p>
            <p className="text-gray-400 text-sm mt-1">Please check your API key and try again</p>
            <button
              onClick={() => fetchAllStocks()}
              className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700"
            >
              Retry
            </button>
          </div>
        )}

        {!loading && stocks.length > 0 && (<>
        {/* Market Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <MarketSummaryCard
            title="Total Market Cap"
            value={totalMarketCap}
            change={0.87}
            icon={<DollarSign className="w-5 h-5 text-indigo-600" />}
          />
          <MarketSummaryCard
            title="Avg P/E Ratio"
            value={avgPE}
            change={-0.32}
            icon={<Activity className="w-5 h-5 text-emerald-600" />}
          />
          <MarketSummaryCard
            title="Top Gainer"
            value={gainers.length > 0 ? `${gainers[0].symbol} +${gainers[0].changePercent.toFixed(2)}%` : 'N/A'}
            change={gainers.length > 0 ? gainers[0].changePercent : 0}
            icon={<TrendingUp className="w-5 h-5 text-emerald-600" />}
          />
          <MarketSummaryCard
            title="Top Loser"
            value={losers.length > 0 ? `${losers[0].symbol} ${losers[0].changePercent.toFixed(2)}%` : 'N/A'}
            change={losers.length > 0 ? losers[0].changePercent : 0}
            icon={<TrendingDown className="w-5 h-5 text-red-500" />}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
          {/* Main Chart */}
          <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
            {selectedStock && (<>
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="flex items-center gap-3">
                  {selectedStock.logo && <img src={selectedStock.logo} alt={selectedStock.symbol} className="w-8 h-8 rounded-lg" />}
                  <h2 className="text-lg font-bold text-gray-900">{selectedStock.symbol}</h2>
                  <span className="text-sm text-gray-500">{selectedStock.name}</span>
                  <span className="text-xs px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full flex items-center gap-1">
                    <Globe className="w-3 h-3" />{selectedStock.exchange}
                  </span>
                </div>
                <div className="flex items-center gap-3 mt-1">
                  <span className="text-3xl font-bold text-gray-900">{formatCurrency(selectedStock.price)}</span>
                  <span className={`flex items-center text-sm font-semibold ${selectedStock.change >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                    {selectedStock.change >= 0 ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
                    {selectedStock.change >= 0 ? '+' : ''}{formatCurrency(selectedStock.change)} ({selectedStock.change >= 0 ? '+' : ''}{selectedStock.changePercent.toFixed(2)}%)
                  </span>
                </div>
              </div>
              <div className="flex gap-1">
                {(['1W', '1M', '3M'] as TimeRange[]).map(t => (
                  <button
                    key={t}
                    onClick={() => setTimeRange(t)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                      timeRange === t
                        ? 'bg-indigo-600 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={selectedStock.change >= 0 ? '#10b981' : '#ef4444'} stopOpacity={0.2} />
                    <stop offset="100%" stopColor={selectedStock.change >= 0 ? '#10b981' : '#ef4444'} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#9ca3af' }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} tickLine={false} axisLine={false} domain={['auto', 'auto']} />
                <Tooltip
                  contentStyle={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: '8px', fontSize: '12px' }}
                  formatter={(value: number) => [formatCurrency(value), 'Price']}
                />
                <Area
                  type="monotone"
                  dataKey="price"
                  stroke={selectedStock.change >= 0 ? '#10b981' : '#ef4444'}
                  strokeWidth={2}
                  fill="url(#chartGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>

            {/* Stock Details */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4 pt-4 border-t border-gray-100">
              {[
                { label: 'Open', value: formatCurrency(selectedStock.open) },
                { label: 'Previous Close', value: formatCurrency(selectedStock.previousClose) },
                { label: 'Day High', value: formatCurrency(selectedStock.dayHigh) },
                { label: 'Day Low', value: formatCurrency(selectedStock.dayLow) },
                { label: '52W High', value: formatCurrency(selectedStock.high52w) },
                { label: '52W Low', value: formatCurrency(selectedStock.low52w) },
                { label: 'P/E Ratio', value: selectedStock.peRatio > 0 ? selectedStock.peRatio.toFixed(1) : 'N/A' },
                { label: 'Shares Out.', value: selectedStock.volume },
              ].map(item => (
                <div key={item.label}>
                  <div className="text-xs text-gray-500">{item.label}</div>
                  <div className="text-sm font-semibold text-gray-900">{item.value}</div>
                </div>
              ))}
            </div>
            </>)}
          </div>

          {/* Right Sidebar */}
          <div className="space-y-6">
            {/* Sector Breakdown */}
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h3 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-indigo-600" />
                Sector Breakdown
              </h3>
              <div className="flex justify-center">
                <PieChart width={200} height={200}>
                  <Pie
                    data={sectorBreakdown}
                    cx={100}
                    cy={100}
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {sectorBreakdown.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: number, name: string) => [`${value} stocks`, name]} />
                </PieChart>
              </div>
              <div className="mt-2 space-y-2">
                {sectorBreakdown.map((s, i) => (
                  <div key={s.name} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
                      <span className="text-gray-600">{s.name}</span>
                    </div>
                    <span className="font-medium text-gray-900">{s.value}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Top Movers */}
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-500" />
                Top Gainers
              </h3>
              <div className="space-y-2">
                {gainers.map(s => (
                  <button
                    key={s.symbol}
                    onClick={() => setSelectedStock(s)}
                    className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 transition-colors text-left"
                  >
                    <div>
                      <div className="text-sm font-semibold text-gray-900">{s.symbol}</div>
                      <div className="text-xs text-gray-500">{formatCurrency(s.price)}</div>
                    </div>
                    <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-md">
                      +{s.changePercent.toFixed(2)}%
                    </span>
                  </button>
                ))}
              </div>

              <h3 className="text-sm font-semibold text-gray-900 mt-5 mb-3 flex items-center gap-2">
                <TrendingDown className="w-4 h-4 text-red-500" />
                Top Losers
              </h3>
              <div className="space-y-2">
                {losers.map(s => (
                  <button
                    key={s.symbol}
                    onClick={() => setSelectedStock(s)}
                    className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 transition-colors text-left"
                  >
                    <div>
                      <div className="text-sm font-semibold text-gray-900">{s.symbol}</div>
                      <div className="text-xs text-gray-500">{formatCurrency(s.price)}</div>
                    </div>
                    <span className="text-xs font-semibold text-red-500 bg-red-50 px-2 py-1 rounded-md">
                      {s.changePercent.toFixed(2)}%
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Stock Table */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
            <h2 className="text-base font-semibold text-gray-900">All Stocks</h2>
            <div className="flex items-center gap-2">
              {sectors.map(s => (
                <button
                  key={s}
                  onClick={() => setSectorFilter(s)}
                  className={`px-3 py-1 text-xs font-medium rounded-full transition-colors ${
                    sectorFilter === s
                      ? 'text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                  style={sectorFilter === s ? { backgroundColor: s === 'All' ? '#6366f1' : (SECTOR_COLORS[s] || '#6366f1') } : {}}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-50">
                  <th className="pl-6 pr-2 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-8"></th>
                  {[
                    { field: 'symbol' as SortField, label: 'Stock' },
                    { field: 'price' as SortField, label: 'Price' },
                    { field: 'change' as SortField, label: 'Change' },
                    { field: 'changePercent' as SortField, label: '% Change' },
                  ].map(col => (
                    <th
                      key={col.field}
                      className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:text-gray-700"
                      onClick={() => handleSort(col.field)}
                    >
                      <div className="flex items-center gap-1">
                        {col.label}
                        <SortIcon field={col.field} />
                      </div>
                    </th>
                  ))}
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">14D Trend</th>
                  {[
                    { field: 'marketCap' as SortField, label: 'Market Cap' },
                    { field: 'volume' as SortField, label: 'Volume' },
                    { field: 'peRatio' as SortField, label: 'P/E' },
                  ].map(col => (
                    <th
                      key={col.field}
                      className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:text-gray-700"
                      onClick={() => handleSort(col.field)}
                    >
                      <div className="flex items-center gap-1">
                        {col.label}
                        <SortIcon field={col.field} />
                      </div>
                    </th>
                  ))}
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Sector</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredStocks.map(stock => (
                  <tr
                    key={stock.symbol}
                    className={`hover:bg-indigo-50/50 cursor-pointer transition-colors ${selectedStock?.symbol === stock.symbol ? 'bg-indigo-50/70' : ''}`}
                    onClick={() => setSelectedStock(stock)}
                  >
                    <td className="pl-6 pr-2 py-3">
                      <button
                        onClick={(e) => { e.stopPropagation(); toggleWatchlist(stock.symbol) }}
                        className="text-gray-300 hover:text-yellow-400 transition-colors"
                      >
                        {watchlist.has(stock.symbol) ? (
                          <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                        ) : (
                          <StarOff className="w-4 h-4" />
                        )}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-sm font-semibold text-gray-900">{stock.symbol}</div>
                      <div className="text-xs text-gray-500 truncate max-w-40">{stock.name}</div>
                    </td>
                    <td className="px-4 py-3 text-sm font-medium text-gray-900">{formatCurrency(stock.price)}</td>
                    <td className={`px-4 py-3 text-sm font-medium ${stock.change >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                      {stock.change >= 0 ? '+' : ''}{formatCurrency(stock.change)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold ${
                        stock.changePercent >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'
                      }`}>
                        {stock.changePercent >= 0 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                        {stock.changePercent >= 0 ? '+' : ''}{stock.changePercent.toFixed(2)}%
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StockMiniChart data={stock.history} positive={stock.change >= 0} />
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">${stock.marketCap}</td>
                    <td className="px-4 py-3 text-sm text-gray-700">{stock.volume}</td>
                    <td className="px-4 py-3 text-sm text-gray-700">{stock.peRatio.toFixed(1)}</td>
                    <td className="px-4 py-3">
                      <span
                        className="text-xs font-medium px-2 py-0.5 rounded-full text-white"
                        style={{ backgroundColor: SECTOR_COLORS[stock.sector] || '#6b7280' }}
                      >
                        {stock.sector}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filteredStocks.length === 0 && (
            <div className="text-center py-12 text-gray-500">
              <Search className="w-8 h-8 mx-auto mb-2 text-gray-300" />
              <p className="text-sm">No stocks found matching your criteria</p>
            </div>
          )}
        </div>

        {/* Comparison Chart */}
        <div className="mt-6 bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
          <h3 className="text-base font-semibold text-gray-900 mb-4">Watchlist Performance Comparison (3M)</h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11, fill: '#9ca3af' }}
                tickLine={false}
                axisLine={false}
                allowDuplicatedCategory={false}
              />
              <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: '8px', fontSize: '12px' }} />
              {stocks.filter(s => watchlist.has(s.symbol)).map((stock, i) => (
                <Line
                  key={stock.symbol}
                  data={stock.history.slice(-90)}
                  type="monotone"
                  dataKey="price"
                  name={stock.symbol}
                  stroke={CHART_COLORS[i % CHART_COLORS.length]}
                  strokeWidth={2}
                  dot={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Footer */}
        <footer className="mt-8 mb-6 text-center text-xs text-gray-400">
          <p>StockPulse Dashboard - Powered by Finnhub real-time market data API.</p>
          <p className="mt-1">Prices update automatically every 60 seconds. {lastUpdated ? `Last updated: ${lastUpdated.toLocaleString()}` : ''}</p>
          <p className="mt-1 text-gray-300">Note: Historical chart data is simulated. Quotes are real-time from Finnhub.</p>
        </footer>
        </>)}
      </main>
    </div>
  )
}

export default App
