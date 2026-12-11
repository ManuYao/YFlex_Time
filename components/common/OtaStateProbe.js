import { useEffect } from 'react';
import * as Updates from 'expo-updates';

import { otaProgress, publishOtaState } from '../../lib/otaState';

/**
 * Seul endroit de l'app qui appelle `Updates.useUpdates()` (voir lib/otaState.js). Il ne rend rien et n'a aucun enfant :
 * les rendus déclenchés par la progression du téléchargement ne coûtent donc presque rien, et le reste de l'app
 * n'est prévenu que lorsque « mise à jour prête » ou son identifiant change.
 */
export default function OtaStateProbe() {
  const { isUpdatePending, isDownloading, downloadProgress, downloadedUpdate } = Updates.useUpdates();
  const updateId = downloadedUpdate?.updateId;
  useEffect(() => {
    publishOtaState({ pending: isUpdatePending, updateId, downloading: isDownloading });
  }, [isUpdatePending, updateId, isDownloading]);
  // Valeur partagée : met la barre du voile à jour sans aucun rendu React.
  useEffect(() => {
    otaProgress.value = isDownloading ? Number(downloadProgress) || 0 : 0;
  }, [isDownloading, downloadProgress]);
  return null;
}
