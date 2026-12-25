<script lang="ts">
  /**
   * Eight bespoke Cute-Edo Ukiyo-e / Surimono woodblock illustrations.
   * Rendered with crisp sumi ink linework & soft Edo mineral pigments designed to
   * multiply-blend seamlessly straight into handmade Kozo Washi paper.
   */
  import type { CuteEdoStampId } from '../lib/edoStamps';

  interface Props {
    stamp: CuteEdoStampId;
    size?: number;
  }

  let { stamp, size = 76 }: Props = $props();
</script>

<svg
  class="edo-stamp-svg"
  width={size}
  height={size}
  viewBox="0 0 120 120"
  aria-hidden="true"
>
  {#if stamp === 'black_cat'}
    <!-- Cute Wide-Eyed Black Edo Cat Draped in Crimson Silk Brocade & Gold Bell -->
    <g stroke="#211a16" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <!-- Flowing crimson silk brocade cloth behind & around cat -->
      <path
        d="M16 96 C22 72, 34 52, 48 48 L74 48 C90 54, 102 74, 106 96 C92 104, 72 98, 60 100 C44 102, 26 103, 16 96 Z"
        fill="#c63d31"
      />
      <!-- Delicate gold brocade swirls on crimson cloth -->
      <path d="M26 88 Q36 80 42 89" fill="none" stroke="#e4be73" stroke-width="1.5" />
      <path d="M80 86 Q90 78 96 87" fill="none" stroke="#e4be73" stroke-width="1.5" />
      <!-- Fluffy curled black tail peeking out left -->
      <path d="M28 76 C14 70, 12 54, 22 50 C28 48, 32 58, 28 66" fill="#231f20" />
      <!-- Round black cat body -->
      <ellipse cx="60" cy="76" rx="22" ry="22" fill="#221e1f" />
      <!-- Cute black paws tucked forward -->
      <ellipse cx="51" cy="94" rx="7" ry="4.5" fill="#221e1f" />
      <ellipse cx="69" cy="94" rx="7" ry="4.5" fill="#221e1f" />
      <!-- Cat head & perky ears -->
      <path d="M40 48 L38 25 L54 37 Z" fill="#221e1f" />
      <path d="M80 48 L82 25 L66 37 Z" fill="#221e1f" />
      <path d="M42 42 L41 31 L50 38 Z" fill="#9c4c48" stroke="none" />
      <path d="M78 42 L79 31 L70 38 Z" fill="#9c4c48" stroke="none" />
      <ellipse cx="60" cy="49" rx="22" ry="18" fill="#221e1f" />
      <!-- Huge adorable shiny eyes -->
      <circle cx="51" cy="48" r="5.5" fill="#f7f0e2" stroke="#d8b062" stroke-width="1.4" />
      <circle cx="69" cy="48" r="5.5" fill="#f7f0e2" stroke="#d8b062" stroke-width="1.4" />
      <circle cx="51.6" cy="48" r="3.6" fill="#181414" stroke="none" />
      <circle cx="69.6" cy="48" r="3.6" fill="#181414" stroke="none" />
      <circle cx="53" cy="46.4" r="1.4" fill="#ffffff" stroke="none" />
      <circle cx="71" cy="46.4" r="1.4" fill="#ffffff" stroke="none" />
      <!-- Tiny blush nose & cat mouth -->
      <polygon points="58,53 62,53 60,55.5" fill="#d98982" stroke="none" />
      <path d="M56 57 Q60 59.5 64 57" fill="none" stroke="#c7b8a8" stroke-width="1.2" />
      <!-- Crimson silk collar cord + dangling antique gold bell -->
      <path d="M42 63 Q60 72 78 63" fill="none" stroke="#e04638" stroke-width="3.6" />
      <path d="M60 68 C68 74, 78 72, 88 79" fill="none" stroke="#c63d31" stroke-width="1.8" />
      <circle cx="60" cy="72" r="5.2" fill="#e0b861" />
      <line x1="56.5" y1="73" x2="63.5" y2="73" stroke="#5a3f18" stroke-width="1.3" />
      <!-- Playful whiskers -->
      <path d="M35 49 L25 46 M35 53 L24 54 M85 49 L95 46 M85 53 L96 54" stroke="#231f20" stroke-width="1.2" />
    </g>
  {:else if stamp === 'tea_spirit'}
    <!-- Serene Pale-Haired Edo Tea Spirit Sipping Steaming Cup -->
    <g stroke="#28211d" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <!-- Soft blue-green bokashi rain mist wash behind -->
      <circle cx="60" cy="54" r="42" fill="#dce5e2" fill-opacity="0.45" stroke="none" />
      <!-- Flowing cream-and-coral kimono sleeves -->
      <path d="M24 106 C24 78, 38 66, 60 66 C82 66, 96 78, 96 106 Z" fill="#efe6d5" />
      <path d="M28 106 C34 90, 44 86, 56 96 L46 106 Z" fill="#df887a" fill-opacity="0.65" stroke="none" />
      <path d="M70 106 C76 92, 86 88, 94 106 Z" fill="#df887a" fill-opacity="0.65" stroke="none" />
      <path d="M48 67 L60 83 L72 67" fill="none" stroke="#c45b4a" stroke-width="2" />
      <!-- Sleek silver-white Edo bob hair -->
      <path d="M34 54 C34 30, 45 22, 60 22 C75 22, 86 30, 86 54 L84 68 L36 68 Z" fill="#ebe7df" />
      <!-- Two cute coral-tipped spirit horns + golden forehead ornament -->
      <path d="M47 26 C44 14, 46 8, 50 11 C53 16, 53 23, 52 27 Z" fill="#d96556" />
      <path d="M73 26 C76 14, 74 8, 70 11 C67 16, 67 23, 68 27 Z" fill="#d96556" />
      <circle cx="60" cy="27" r="4.5" fill="#d4b165" />
      <!-- Serene pale face with closed peaceful eyes -->
      <ellipse cx="60" cy="49" rx="17" ry="15" fill="#fbf5ea" />
      <!-- Hair bangs -->
      <path d="M42 42 L44 33 L76 33 L78 42 L72 41 L66 43 L60 40 L54 43 L48 41 Z" fill="#ebe7df" />
      <!-- Closed peaceful eyes with subtle crimson liner -->
      <path d="M48 50 Q52 53 56 50" fill="none" stroke="#8a3830" stroke-width="1.8" />
      <path d="M64 50 Q68 53 72 50" fill="none" stroke="#8a3830" stroke-width="1.8" />
      <circle cx="47" cy="54" r="3" fill="#e9a9a2" fill-opacity="0.55" stroke="none" />
      <circle cx="73" cy="54" r="3" fill="#e9a9a2" fill-opacity="0.55" stroke="none" />
      <!-- Delicate hands cradling warm ceramic teacup -->
      <path d="M48 72 L72 72 L69 83 Q60 87 51 83 Z" fill="#f2e6cf" />
      <ellipse cx="60" cy="72" rx="12" ry="3.2" fill="#9fb086" />
      <!-- Stylized Edo curling steam cloud rising -->
      <path d="M54 67 C42 63, 24 66, 18 59 C14 54, 24 52, 34 54 C42 56, 48 52, 52 58" fill="#fbf5ea" fill-opacity="0.82" stroke="#9b8d7a" stroke-width="1.3" />
    </g>
  {:else if stamp === 'rain_umbrella'}
    <!-- Cute Vermilion Edo Wagasa Umbrella, Teru-Teru-Bōzu Charm & Pink Hydrangea -->
    <g stroke="#26201c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <!-- Soft rain streaks -->
      <path d="M22 16 L16 34 M96 14 L90 32 M104 42 L99 58 M16 56 L11 72" stroke="#7892a3" stroke-width="1.2" opacity="0.65" />
      <!-- Bamboo umbrella handle -->
      <line x1="70" y1="22" x2="40" y2="96" stroke="#8c6840" stroke-width="4" />
      <!-- Tilted crimson wagasa canopy -->
      <path d="M20 46 C34 18, 78 14, 102 44 C88 46, 74 52, 60 54 C44 56, 30 52, 20 46 Z" fill="#c2483b" />
      <!-- Bamboo ribs radiating from top cap -->
      <path d="M64 23 L34 49 M64 23 L50 53 M64 23 L68 52 M64 23 L86 46" stroke="#6b251d" stroke-width="1.2" />
      <circle cx="64" cy="22" r="4" fill="#3a2c20" />
      <!-- Adorable white Teru-Teru-Bōzu weather doll hanging from right tip -->
      <line x1="94" y1="44" x2="94" y2="54" stroke="#5e5042" stroke-width="1.2" />
      <circle cx="94" cy="59" r="6.5" fill="#faf4e8" />
      <path d="M88 64 L85 78 L94 75 L103 78 L100 64 Z" fill="#faf4e8" />
      <line x1="89" y1="65" x2="99" y2="65" stroke="#c2483b" stroke-width="1.8" />
      <circle cx="92" cy="58.5" r="0.9" fill="#26201c" stroke="none" />
      <circle cx="96" cy="58.5" r="0.9" fill="#26201c" stroke="none" />
      <!-- Cluster of soft pink Edo hydrangeas & sage leaves at bottom -->
      <path d="M46 98 C34 90, 26 96, 32 106 C40 108, 46 104, 46 98 Z" fill="#6f8e68" />
      <path d="M74 96 C86 88, 96 94, 90 105 C82 108, 74 103, 74 96 Z" fill="#6f8e68" />
      {#each [[52, 88], [62, 84], [72, 90], [58, 96], [68, 98], [46, 95]] as [hx, hy], i (i)}
        <circle cx={hx} cy={hy} r="6.8" fill={i % 2 === 0 ? '#e6a8b2' : '#d8b4cb'} stroke="#8a5a68" stroke-width="1.2" />
        <circle cx={hx} cy={hy} r="1.4" fill="#f7edd4" stroke="none" />
      {/each}
    </g>
  {:else if stamp === 'crane_moon'}
    <!-- Stylized Edo Crane Gliding Across Warm Gold Full Moon with Temple Bell -->
    <g stroke="#26201c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <!-- Warm pale antique gold full moon -->
      <circle cx="58" cy="52" r="34" fill="#e4c686" fill-opacity="0.72" stroke="#b8944a" stroke-width="1.2" />
      <!-- Graceful gliding white Japanese crane -->
      <path
        d="M22 60 C34 46, 48 44, 62 52 C74 40, 88 34, 102 36 C90 48, 78 58, 66 64 C78 68, 86 76, 92 84 C76 80, 62 72, 50 66 C38 72, 26 70, 22 60 Z"
        fill="#faf5ea"
      />
      <!-- Black primary wing tips & tail feathers -->
      <path d="M84 40 C92 36, 98 35, 102 36 C96 42, 90 47, 84 50 Z" fill="#231f1e" />
      <path d="M78 72 C84 76, 88 80, 92 84 C84 82, 78 79, 73 75 Z" fill="#231f1e" />
      <!-- Delicate neck, red crane crown & beak -->
      <path d="M36 53 C28 45, 22 44, 18 48" fill="none" stroke="#faf5ea" stroke-width="4.5" />
      <path d="M36 53 C28 45, 22 44, 18 48" fill="none" stroke="#26201c" stroke-width="1.6" />
      <circle cx="21" cy="46" r="3.6" fill="#faf5ea" />
      <circle cx="21.5" cy="44" r="1.8" fill="#c63b2f" stroke="none" />
      <path d="M17 47 L10 49 L17 49.5 Z" fill="#c99b44" />
      <!-- Hanging antique bronze temple bells & red silk tassel below -->
      <line x1="40" y1="82" x2="40" y2="92" stroke="#b5382c" stroke-width="1.6" />
      <circle cx="40" cy="97" r="7.5" fill="#c7a458" />
      <path d="M37 98 L43 98 M40 98 L40 103" stroke="#473517" stroke-width="1.6" />
      <circle cx="56" cy="100" r="6" fill="#d3b26a" />
      <path d="M53.5 101 L58.5 101" stroke="#473517" stroke-width="1.4" />
    </g>
  {:else if stamp === 'white_tiger'}
    <!-- Spirited Cute White Tiger Spirit Crest, Red Silk Musubi Knot & Swirling Sumi Clouds -->
    <g stroke="#241e1a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <!-- Swirling sumi ink flame wisps -->
      <path d="M18 48 C10 38, 20 26, 30 34 C24 38, 24 44, 30 48" fill="#4f4a45" fill-opacity="0.35" />
      <path d="M102 48 C110 38, 100 26, 90 34 C96 38, 96 44, 90 48" fill="#4f4a45" fill-opacity="0.35" />
      <!-- Red sun orb crowning antlers/ears -->
      <circle cx="60" cy="20" r="6" fill="#c43b2e" />
      <!-- Cute fluffy white tiger face & ears -->
      <circle cx="40" cy="36" r="8" fill="#faf6ee" />
      <circle cx="80" cy="36" r="8" fill="#faf6ee" />
      <circle cx="40" cy="36" r="4" fill="#2c2623" stroke="none" />
      <circle cx="80" cy="36" r="4" fill="#2c2623" stroke="none" />
      <ellipse cx="60" cy="52" rx="24" ry="20" fill="#faf6ee" />
      <!-- Crisp sumi tiger stripes on forehead & cheeks -->
      <path d="M54 35 L56 42 M60 33 L60 43 M66 35 L64 42" stroke="#241e1a" stroke-width="2.2" />
      <path d="M38 52 L45 53 M39 58 L45 57 M82 52 L75 53 M81 58 L75 57" stroke="#241e1a" stroke-width="1.8" />
      <!-- Fierce-cute amber eyes -->
      <ellipse cx="50" cy="51" rx="4" ry="3.2" fill="#d9a648" />
      <ellipse cx="70" cy="51" rx="4" ry="3.2" fill="#d9a648" />
      <circle cx="50" cy="51" r="1.7" fill="#1e1916" stroke="none" />
      <circle cx="70" cy="51" r="1.7" fill="#1e1916" stroke="none" />
      <polygon points="57,56 63,56 60,59.5" fill="#d17c76" stroke="none" />
      <path d="M54 61 Q60 65 66 61" fill="none" stroke="#241e1a" stroke-width="1.5" />
      <!-- Ornate crimson Chinese/Edo silk musubi knot + jade charm underneath -->
      <path
        d="M44 82 C36 74, 46 68, 60 76 C74 68, 84 74, 76 82 C84 90, 74 96, 60 88 C46 96, 36 90, 44 82 Z"
        fill="none"
        stroke="#c43b2e"
        stroke-width="4"
      />
      <circle cx="60" cy="96" r="7.5" fill="none" stroke="#7da18e" stroke-width="3.6" />
      <path d="M55 103 L52 112 M65 103 L68 112" stroke="#c43b2e" stroke-width="2.6" />
    </g>
  {:else if stamp === 'camellia'}
    <!-- Sakuran-Style Bold Edo Vermilion Camellia & Sage Leaves -->
    <g stroke="#241c18" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
      <!-- Sage-green kimono-patterned camellia leaves -->
      <path d="M58 64 C32 58, 16 74, 22 92 C40 94, 54 84, 58 64 Z" fill="#638768" />
      <path d="M64 62 C88 50, 104 62, 100 84 C84 88, 70 80, 64 62 Z" fill="#527557" />
      <path d="M56 36 C44 16, 64 8, 74 24 C74 34, 66 40, 56 36 Z" fill="#638768" />
      <!-- Delicate leaf veins -->
      <path d="M26 88 L52 68 M94 80 L68 65" stroke="#241c18" stroke-width="1.2" />
      <!-- Multi-layered crimson camellia petals -->
      <circle cx="44" cy="52" r="16" fill="#cc4a3e" />
      <circle cx="76" cy="50" r="16" fill="#c43f34" />
      <circle cx="60" cy="36" r="16" fill="#d4564a" />
      <circle cx="50" cy="70" r="15" fill="#bf3b30" />
      <circle cx="72" cy="68" r="15" fill="#cc4a3e" />
      <!-- Inner petals -->
      <circle cx="60" cy="56" r="15" fill="#df6659" />
      <!-- Golden stamen crown -->
      <circle cx="60" cy="56" r="7.5" fill="#e8c264" />
      {#each [[55, 53], [60, 50], [65, 53], [57, 60], [63, 60], [60, 56]] as [sx, sy], i (i)}
        <circle cx={sx} cy={sy} r="1.4" fill="#9e5a1d" stroke="none" />
      {/each}
      <!-- Cute small plum bud on twig -->
      <path d="M74 86 Q88 94 98 104" fill="none" stroke="#473427" stroke-width="2.2" />
      <circle cx="94" cy="98" r="5" fill="#e89a96" />
    </g>
  {:else if stamp === 'shiba_nap'}
    <!-- Adorable Curled-Up Sleeping Shiba Puppy Beside Warm Teacup & Plum Petals -->
    <g stroke="#261f1a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <!-- Cozy curled Shiba body -->
      <path
        d="M22 78 C20 50, 44 36, 68 42 C92 48, 100 68, 92 84 C84 98, 42 98, 28 90 C22 86, 22 82, 22 78 Z"
        fill="#d18e54"
      />
      <!-- Soft cream belly / tucked chest patch -->
      <path d="M36 86 C48 72, 68 72, 78 86 C68 94, 46 94, 36 86 Z" fill="#f7eee0" stroke="none" />
      <!-- Curled fluffy Shiba tail on right -->
      <path d="M84 56 C98 46, 106 60, 96 72 C90 78, 80 74, 82 66" fill="#d99a62" />
      <!-- Sleepy Shiba head resting on paws -->
      <path d="M30 52 L28 36 L42 44 Z" fill="#c78248" />
      <path d="M58 46 L68 34 L68 50 Z" fill="#c78248" />
      <ellipse cx="48" cy="64" rx="20" ry="16" fill="#d8975c" />
      <!-- Cream cheeks & snout -->
      <ellipse cx="48" cy="70" rx="14" ry="9" fill="#f8efe2" stroke="none" />
      <!-- Happy curved sleeping eyes -->
      <path d="M38 62 Q42 66 46 62" fill="none" stroke="#261f1a" stroke-width="1.8" />
      <path d="M52 62 Q56 66 60 62" fill="none" stroke="#261f1a" stroke-width="1.8" />
      <circle cx="49" cy="68" r="2.6" fill="#2b211c" stroke="none" />
      <circle cx="36" cy="68" r="2.6" fill="#e59a92" fill-opacity="0.6" stroke="none" />
      <circle cx="62" cy="68" r="2.6" fill="#e59a92" fill-opacity="0.6" stroke="none" />
      <!-- Tiny resting cream paw -->
      <ellipse cx="32" cy="84" rx="7" ry="4.5" fill="#f7eee0" />
      <!-- Falling blush plum petals & tiny warm teacup -->
      <ellipse cx="88" cy="30" rx="4.5" ry="2.6" transform="rotate(-24 88 30)" fill="#eba5a8" stroke="#9e5a60" stroke-width="1" />
      <ellipse cx="22" cy="28" rx="4" ry="2.3" transform="rotate(30 22 28)" fill="#eba5a8" stroke="#9e5a60" stroke-width="1" />
      <path d="M84 90 L102 90 L100 101 Q93 104 86 101 Z" fill="#89a187" />
    </g>
  {:else}
    <!-- Glowing Edo Paper Chōchin Lantern, Curling Incense & Autumn Maple -->
    <g stroke="#261f1a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <!-- Warm lantern glow halo -->
      <circle cx="58" cy="62" r="34" fill="#f0c87d" fill-opacity="0.42" stroke="none" />
      <!-- Overhead branch -->
      <path d="M14 22 Q54 14 104 26" fill="none" stroke="#4f3a2a" stroke-width="3" />
      <line x1="58" y1="20" x2="58" y2="32" stroke="#261f1a" stroke-width="1.6" />
      <!-- Top & bottom black lacquer caps -->
      <rect x="46" y="31" width="24" height="6" rx="2" fill="#2c2420" />
      <rect x="48" y="87" width="20" height="6" rx="2" fill="#2c2420" />
      <!-- Ribbed warm coral-cream paper lantern body -->
      <ellipse cx="58" cy="62" rx="23" ry="27" fill="#f2d6a7" />
      <path d="M36 54 Q58 60 80 54 M35 62 Q58 68 81 62 M37 70 Q58 76 79 70 M40 46 Q58 51 76 46 M40 78 Q58 83 76 78" fill="none" stroke="#c2503a" stroke-width="1.3" />
      <!-- Vermilion top wash on lantern -->
      <path d="M40 44 C46 36, 70 36, 76 44 C66 49, 50 49, 40 44 Z" fill="#c74336" fill-opacity="0.72" stroke="none" />
      <!-- Dangling crimson silk tassel -->
      <line x1="58" y1="93" x2="58" y2="108" stroke="#c23c30" stroke-width="2.6" />
      <!-- Curling incense smoke wisp -->
      <path d="M88 86 C98 76, 86 64, 96 52 C102 45, 96 38, 92 35" fill="none" stroke="#7d746b" stroke-width="1.4" stroke-dasharray="3 2" />
      <!-- Crimson autumn maple leaf on left twig -->
      <path d="M28 24 L20 34 L27 33 L24 44 L32 37 L38 42 L35 32 L42 30 L32 26 Z" fill="#c94635" stroke="#6b231b" stroke-width="1.2" />
    </g>
  {/if}
</svg>

<style>
  .edo-stamp-svg {
    display: block;
    flex-shrink: 0;
    pointer-events: none;
  }
</style>
