import {
  Image,
  ArrowLeft,
  BookOpen,
  Calendar,
  ChartNoAxesColumn,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  CodeXml,
  Compass,
  Copy,
  CornerDownLeft,
  Ellipsis,
  ExternalLink,
  Eye,
  FlaskConical,
  Folder,
  House,
  Info,
  Keyboard,
  List,
  ListChecks,
  LoaderCircle,
  Maximize2,
  Menu,
  Mic,
  MicOff,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Scan,
  Search,
  Send,
  SlidersHorizontal,
  Target,
  Trash2,
  TrendingUp,
  TriangleAlert,
  Volume2,
  VolumeX,
  Waypoints,
  X,
  type LucideIcon,
  Archive,
  Box,
  CircleDashed,
  Cloud,
  Cog,
  Database,
  Globe,
  Layers,
  Monitor,
  Server,
  Split,
  TextSearch,
  Zap,
  Moon,
} from "lucide-react";

interface IconProps {
  size?: number;
  className?: string;
}

/** Every icon comes from one set at one weight, and is hidden from assistive technology: the control beside it carries the name. */
function icon(Glyph: LucideIcon) {
  return function Icon({ size = 16, className }: IconProps) {
    return <Glyph size={size} strokeWidth={1.75} aria-hidden="true" focusable="false" className={`shrink-0 ${className ?? ""}`} />;
  };
}

export const CheckIcon = icon(Check);
export const WarnIcon = icon(TriangleAlert);
export const CrossIcon = icon(X);
export const SlidersIcon = icon(SlidersHorizontal);
export const ChevronDownIcon = icon(ChevronDown);
export const ClockIcon = icon(Clock);
export const PauseIcon = icon(Pause);
export const PlayIcon = icon(Play);
export const SendIcon = icon(Send);
export const CopyIcon = icon(Copy);
export const ArrowLeftIcon = icon(ArrowLeft);
export const ImageIcon = icon(Image);
export const InfoIcon = icon(Info);
export const EyeIcon = icon(Eye);
export const PlusIcon = icon(Plus);
export const MinusIcon = icon(Minus);
export const CircleIcon = icon(Circle);
export const MoreIcon = icon(Ellipsis);
export const TrashIcon = icon(Trash2);
export const MicIcon = icon(Mic);
export const MicOffIcon = icon(MicOff);
export const VolumeIcon = icon(Volume2);
export const VolumeXIcon = icon(VolumeX);
export const MoonIcon = icon(Moon);
export const BarChartIcon = icon(ChartNoAxesColumn);
export const ScanIcon = icon(Scan);
export const ExpandIcon = icon(Maximize2);
export const ShrinkIcon = icon(Minimize2);
export const ChevronRightIcon = icon(ChevronRight);
export const ChevronLeftIcon = icon(ChevronLeft);
export const CalendarIcon = icon(Calendar);
export const CompassIcon = icon(Compass);
export const TargetIcon = icon(Target);
export const RedoIcon = icon(RotateCcw);
export const ListIcon = icon(List);
export const ExternalIcon = icon(ExternalLink);
export const NetworkIcon = icon(Waypoints);
export const CodeIcon = icon(CodeXml);
export const FolderIcon = icon(Folder);
export const SearchIcon = icon(Search);
export const HomeIcon = icon(House);
export const TrendIcon = icon(TrendingUp);
export const KeyboardIcon = icon(Keyboard);
export const FlaskIcon = icon(FlaskConical);
export const EnterIcon = icon(CornerDownLeft);
export const MenuIcon = icon(Menu);
export const BookIcon = icon(BookOpen);
export const ChecksIcon = icon(ListChecks);

export const ClientIcon = icon(Monitor);
export const BalancerIcon = icon(Split);
export const ServiceIcon = icon(Server);
export const WorkerIcon = icon(Cog);
export const DatabaseIcon = icon(Database);
export const CacheIcon = icon(Zap);
export const QueueIcon = icon(Layers);
export const StorageIcon = icon(Archive);
export const CdnIcon = icon(Cloud);
export const SearchIndexIcon = icon(TextSearch);
export const ExternalSystemIcon = icon(Globe);
export const ClassIcon = icon(Box);
export const InterfaceIcon = icon(CircleDashed);

export function PlayFilledIcon({ size = 16, className }: IconProps) {
  return <Play size={size} strokeWidth={1.75} fill="currentColor" aria-hidden="true" focusable="false" className={`shrink-0 ${className ?? ""}`} />;
}

export function SpinnerIcon({ size = 16, className }: IconProps) {
  return <LoaderCircle size={size} strokeWidth={2} aria-hidden="true" focusable="false" className={`spin shrink-0 ${className ?? ""}`} />;
}
