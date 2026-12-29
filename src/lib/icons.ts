/**
 * Curated icon set — the only place UI icons are imported from.
 * Lucide thin line icons (1.5px stroke, rounded caps) replace Stitch's Material Symbols.
 * Brand glyphs (Instagram, wax seal) are custom SVGs in components, not Lucide.
 */

export {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgePercent,
  Boxes,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleAlert,
  ClipboardList,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Filter,
  Gift,
  Heart,
  Info,
  LayoutDashboard,
  Lock,
  Mail,
  Menu,
  MessageCircle,
  Minus,
  Package,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Ruler,
  Search,
  Settings,
  Shapes,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  Truck,
  UserRound,
  Users,
  X,
} from 'lucide-react';

/** Default presentation for every icon. */
export const iconDefaults = {
  size: 20,
  strokeWidth: 1.5,
  'aria-hidden': true,
  focusable: false,
} as const;
