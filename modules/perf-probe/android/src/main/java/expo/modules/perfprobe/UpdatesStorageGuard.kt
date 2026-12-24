package expo.modules.perfprobe

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.net.Uri
import android.util.Log
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

// Garde-fou du dossier des mises à jour (24/12/2026).
//
// Contexte : après des centaines de mises à jour OTA de test, le dossier « .expo-internal » (fichiers des mises
// à jour téléchargées) et la base « updates.db » d'expo-updates avaient grossi jusqu'à ~1 Go. Au démarrage,
// expo-updates charge d'un coup la liste de TOUT ce qu'il doit supprimer : le tas Java (256 Mo) se remplit en
// quelques secondes, l'app plante avant d'avoir nettoyé, et ça recommence à chaque lancement.
//
// Ici : au tout début du processus (avant Application.onCreate, donc avant expo-updates), on mesure ces deux
// éléments ; si l'un dépasse sa limite on les supprime. L'app repart alors de la version embarquée dans l'APK
// et retélécharge la dernière mise à jour. JAMAIS touchés : les réglages, le planning, les mix, l'historique
// (AsyncStorage = base « RKStorage »), les sons, tout le reste.
//
// Règles : jamais d'exception vers le système (tout est protégé) ; mesure = simple lecture des tailles de
// fichiers (quelques millisecondes quand tout est sain) ; chaque passage laisse une trace lisible dans
// Paramètres › Mémoire.
internal object UpdatesStorageGuard {
  private const val TAG = "FlexUpdatesGuard"
  private const val PREFS = "flex_updates_guard"

  // Un état sain pèse quelques dizaines de Mo (la dernière mise à jour + la précédente).
  private const val MAX_DIR_BYTES = 120L * 1024L * 1024L
  private const val MAX_DB_BYTES = 20L * 1024L * 1024L
  private const val MAX_LOG_BYTES = 8L * 1024L * 1024L

  private const val MB = 1024L * 1024L

  private fun sizeOf(file: File): Long {
    if (!file.exists()) return 0L
    if (file.isFile) return file.length()
    val children = file.listFiles() ?: return 0L
    var total = 0L
    for (child in children) total += sizeOf(child)
    return total
  }

  private fun mo(bytes: Long): String {
    return if (bytes >= 10L * MB) "${bytes / MB} Mo" else String.format(Locale.US, "%.1f Mo", bytes.toDouble() / MB.toDouble())
  }

  private fun stamp(ms: Long): String {
    return try {
      SimpleDateFormat("dd/MM HH:mm", Locale.FRANCE).format(Date(ms))
    } catch (e: Throwable) {
      ""
    }
  }

  // Les éléments les plus gros des dossiers de l'app (pour savoir QUOI pèse, si ce n'est pas ce qu'on croit).
  private fun biggest(context: Context): String {
    val rows = ArrayList<Pair<String, Long>>()
    try {
      val roots = listOf(
        "files" to context.filesDir,
        "databases" to context.getDatabasePath("x").parentFile,
        "cache" to context.cacheDir
      )
      for ((label, root) in roots) {
        val children = root?.listFiles() ?: continue
        for (child in children) {
          val size = sizeOf(child)
          if (size >= MB) rows.add(Pair("$label/${child.name}", size))
        }
      }
    } catch (e: Throwable) {
      // Rien : la liste restera incomplète.
    }
    rows.sortByDescending { it.second }
    return rows.take(5).joinToString(" ; ") { "${it.first} ${mo(it.second)}" }
  }

  // Journaux internes d'expo-updates (expo-modules-core) : « dev.expo.modules.core.logging.<catégorie> » dans files/.
  // Au démarrage expo-updates les RELIT EN ENTIER (readLines) pour retirer les lignes de plus d'un jour : un fichier
  // de plusieurs centaines de Mo remplit le tas Java avant la fin et l'app plante à chaque lancement (24/12/2026 : 806 Mo).
  private const val LOG_PREFIX = "dev.expo.modules.core.logging."

  private fun logFiles(context: Context): List<File> {
    return try {
      (context.filesDir.listFiles() ?: emptyArray<File>()).filter { it.isFile && it.name.startsWith(LOG_PREFIX) }
    } catch (e: Throwable) {
      emptyList()
    }
  }

  fun run(context: Context) {
    try {
      val updatesDir = File(context.filesDir, ".expo-internal")
      val dbFiles = listOf("updates.db", "updates.db-wal", "updates.db-shm", "updates.db-journal")
        .map { context.getDatabasePath(it) }
      val logs = logFiles(context)

      val dirBytes = sizeOf(updatesDir)
      var dbBytes = 0L
      for (f in dbFiles) if (f.exists()) dbBytes += f.length()
      var logBytes = 0L
      for (f in logs) logBytes += f.length()

      val done = ArrayList<String>()
      var freed = 0L
      var complete = true
      val big = if (dirBytes > MAX_DIR_BYTES || dbBytes > MAX_DB_BYTES || logBytes > MAX_LOG_BYTES) biggest(context) else ""

      if (logBytes > MAX_LOG_BYTES) {
        var ok = true
        for (f in logs) if (!f.delete()) ok = false
        if (!ok) complete = false
        freed += logBytes
        done.add("journal ${mo(logBytes)}")
      }
      if (dirBytes > MAX_DIR_BYTES || dbBytes > MAX_DB_BYTES) {
        val dirOk = if (updatesDir.exists()) updatesDir.deleteRecursively() else true
        var dbOk = true
        for (f in dbFiles) {
          if (f.exists() && !f.delete()) dbOk = false
        }
        if (!dirOk || !dbOk) complete = false
        freed += dirBytes + dbBytes
        done.add("mises à jour ${mo(dirBytes + dbBytes)}")
      }

      var result = "aucun nettoyage"
      if (done.isNotEmpty()) {
        result = (if (complete) "NETTOYÉ" else "nettoyage incomplet") + " : " + done.joinToString(" + ")
        Log.w(TAG, "$result ($big)")
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        prefs.edit()
          .putLong("lastCleanAt", System.currentTimeMillis())
          .putLong("lastCleanFreed", freed)
          .putString("lastCleanBig", big)
          .putInt("cleanCount", prefs.getInt("cleanCount", 0) + 1)
          .commit()
      }

      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
        .putLong("checkedAt", System.currentTimeMillis())
        .putLong("dirBytes", dirBytes)
        .putLong("dbBytes", dbBytes)
        .putLong("logBytes", logBytes)
        .putString("result", result)
        .commit()
    } catch (e: Throwable) {
      try {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
          .putLong("checkedAt", System.currentTimeMillis())
          .putString("result", "erreur : " + e.toString())
          .commit()
      } catch (ignored: Throwable) {
        // Rien de plus à faire.
      }
    }
  }
  // Texte lisible pour Paramètres › Mémoire (vide si le garde-fou n'a jamais tourné).
  fun summary(context: Context): String {
    return try {
      val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val checkedAt = p.getLong("checkedAt", 0L)
      if (checkedAt == 0L) return ""
      val lines = ArrayList<String>()
      lines.add("Vérifié au démarrage : ${stamp(checkedAt)} · ${p.getString("result", "") ?: ""}")
      lines.add("Dossier des mises à jour : ${mo(p.getLong("dirBytes", 0L))} (limite ${mo(MAX_DIR_BYTES)}) · base : ${mo(p.getLong("dbBytes", 0L))} (limite ${mo(MAX_DB_BYTES)}) · journal interne : ${mo(p.getLong("logBytes", 0L))} (limite ${mo(MAX_LOG_BYTES)})")
      val cleanCount = p.getInt("cleanCount", 0)
      if (cleanCount > 0) {
        lines.add("Nettoyages faits : $cleanCount · dernier le ${stamp(p.getLong("lastCleanAt", 0L))} : ${mo(p.getLong("lastCleanFreed", 0L))} libérés")
        val big = p.getString("lastCleanBig", "") ?: ""
        if (big.isNotEmpty()) lines.add("Plus gros éléments à ce moment-là : $big")
      }
      lines.add("Plus gros éléments maintenant : ${biggest(context).ifEmpty { "rien de plus d'1 Mo" }}")
      lines.joinToString("\n")
    } catch (e: Throwable) {
      ""
    }
  }
}

// Fournisseur de contenu SANS contenu : Android le crée au tout début du processus, avant Application.onCreate
// (donc avant expo-updates), ce qui permet de passer le garde-fou au bon moment.
class UpdatesGuardProvider : ContentProvider() {
  override fun onCreate(): Boolean {
    try {
      val ctx = context
      if (ctx != null) UpdatesStorageGuard.run(ctx)
    } catch (e: Throwable) {
      // Jamais d'exception ici : un échec ne doit pas empêcher l'app de démarrer.
    }
    return true
  }

  override fun query(
    uri: Uri,
    projection: Array<out String>?,
    selection: String?,
    selectionArgs: Array<out String>?,
    sortOrder: String?
  ): Cursor? = null

  override fun getType(uri: Uri): String? = null

  override fun insert(uri: Uri, values: ContentValues?): Uri? = null

  override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0

  override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?): Int = 0
}
