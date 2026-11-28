<script lang="ts">
  import { t } from '../i18n.svelte';
  import { help, toggleHelpLevel } from '../help.svelte';
</script>

<button type="button" class="quiet small help-toggle" onclick={toggleHelpLevel} title={t('help.level.title')}>
  {help.level === 'beginner' ? t('help.level.beginner') : t('help.level.compact')}
</button>

<style>
  .help-toggle {
    padding: 2px 8px;
    margin-left: auto;
    font-size: 12px;
  }
</style>
