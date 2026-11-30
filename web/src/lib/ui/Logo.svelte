<script lang="ts">
  import logo from '../../assets/logo.svg';

  interface Props {
    size?: number;
    /** The main menu's big logo floats and glows a little. */
    alive?: boolean;
  }

  let { size = 20, alive = false }: Props = $props();
</script>

<img class="logo" class:alive src={logo} alt="KubeJS Lab" width={size} height={size} style:--r={`${Math.max(2, Math.round(size / 6))}px`} />

<style>
  .logo {
    display: block;
    flex-shrink: 0;
    border-radius: var(--r);
  }

  .alive {
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--brand) 35%, transparent);
    animation:
      logo-float 5s ease-in-out infinite,
      logo-glow 5s ease-in-out infinite;
  }

  @keyframes logo-float {
    0%,
    100% {
      transform: translateY(0);
    }
    50% {
      transform: translateY(-3px);
    }
  }

  @keyframes logo-glow {
    0%,
    100% {
      filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.5));
    }
    50% {
      filter: drop-shadow(0 6px 16px color-mix(in srgb, var(--brand) 45%, transparent));
    }
  }
</style>
