import {
  Headphones, Laptop, Smartphone, Watch, Speaker, Camera, Keyboard, Monitor, Gamepad2, Cpu,
  Lamp, Sofa, BedDouble, Armchair, Flower2, Bath, Flame, Coffee, CupSoda, Bean, Croissant, Wheat,
  Backpack, Tent, Mountain, Compass, Flashlight, Footprints, Shirt, Dumbbell, Bike, Glasses,
  BookOpen, PenTool, NotebookPen, Palette, Pencil, Ruler, Sparkles, Droplet, Leaf, Sun, Gem,
  Baby, Blocks, Puzzle, Rocket, Gift, Package, Umbrella, Utensils, Heart, Store, Zap,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export const iconMap: Record<string, LucideIcon> = {
  headphones: Headphones, laptop: Laptop, smartphone: Smartphone, watch: Watch, speaker: Speaker,
  camera: Camera, keyboard: Keyboard, monitor: Monitor, gamepad: Gamepad2, cpu: Cpu,
  lamp: Lamp, sofa: Sofa, bed: BedDouble, armchair: Armchair, flower: Flower2, bath: Bath, flame: Flame,
  coffee: Coffee, cup: CupSoda, bean: Bean, croissant: Croissant, wheat: Wheat,
  backpack: Backpack, tent: Tent, mountain: Mountain, compass: Compass, flashlight: Flashlight,
  footprints: Footprints, shirt: Shirt, dumbbell: Dumbbell, bike: Bike, glasses: Glasses,
  book: BookOpen, pen: PenTool, notebook: NotebookPen, palette: Palette, pencil: Pencil, ruler: Ruler,
  sparkles: Sparkles, droplet: Droplet, leaf: Leaf, sun: Sun, gem: Gem,
  baby: Baby, blocks: Blocks, puzzle: Puzzle, rocket: Rocket, gift: Gift, package: Package,
  umbrella: Umbrella, utensils: Utensils, heart: Heart, store: Store, zap: Zap,
}

export const productIconOptions = Object.keys(iconMap)

export function getIcon(name: string): LucideIcon {
  return iconMap[name] ?? Package
}
