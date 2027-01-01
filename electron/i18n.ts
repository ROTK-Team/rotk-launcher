import type { AppLocale } from "../shared/locale.js";

export const MAIN_COPY = {
  en: {
    unexpectedError: "An unexpected error occurred.",
    installationCancelled: "Installation cancelled.",
    windowUnavailable: "The launcher window is unavailable.",
    selectSourceFirst: "Select the H1Z1 client first.",
    selectBoth: "Choose where the standalone copy should be created.",
    destinationNotNeeded: "This standalone client can be used directly.",
    clientInUse: "Close H1Z1 before changing its installation.",
    installationInProgress: "An installation is already in progress.",
    driveUnavailable: "This drive is not available.",
    steamUnavailable: "Steam could not be opened. Install H1Z1 (Z1 Battle Royale) from your Steam library.",
    clientNotReady: "The ROTK client is not ready.",
    identityLocked: "Close H1Z1 before changing the ROTK account key.",
    serverLocked: "Close H1Z1 before changing the ROTK server.",
    unknownServer: "This ROTK server is not available in this launcher.",
    unknownRole: "This ROTK launch mode is not supported.",
    keyRequired: "Add the ROTK launcher key from your account before playing.",
    adminKeyRequired: "Add the administrator key for this server, or switch back to player mode.",
    unauthorizedLink: "This ROTK link is not allowed.",
    sourceDialog: {
      title: "Choose the H1Z1 client",
      message: "Standalone clients are used directly. Steam clients are copied before ROTK configures them.",
      button: "Select client",
    },
    destinationDialog: {
      title: "Where should the independent ROTK installation be created?",
      message: (directory: string) => `The launcher will create a ${directory} subfolder.`,
      button: "Install ROTK here",
    },
    startupTitle: "ROTK Launcher could not start",
    startupSafety: "No H1Z1 files were modified.",
    elevation: {
      "check-failed": "Windows administrator rights could not be verified. The launcher will close. Try Run as administrator.",
      "helper-damaged": "A launcher file is missing or damaged, often after an interrupted update. The launcher will close. Reinstall ROTK Launcher over your current installation.",
      required: "ROTK Launcher requires Windows administrator rights and will close. Use Run as administrator to start it.",
      development: "ROTK Launcher requires administrator rights. Start the development terminal as administrator, then run the launcher again.",
      "relaunch-failed": "Windows could not restart ROTK Launcher as administrator. The launcher will close. Try Run as administrator.",
    },
    elevationDeclined: {
      message: "ROTK Launcher needs Windows administrator rights to check and start the game. Click Yes in the Windows window that opens.",
      retry: "Try again",
      quit: "Quit",
    },
    rendererGone: (reason: string) =>
      `The launcher window's process stopped (${reason}). Restart the launcher; if this happens again, send %APPDATA%\\ROTK Launcher\\startup.log to the ROTK team.`,
    launcherError: (id: string, message: string) => `Launcher error ${id}: ${message}`,
    update: {
      required: "Update the ROTK launcher before playing.",
      unavailable: "Launcher updates are only available in the installed launcher.",
      "no-update": "No launcher update is available yet.",
      "not-downloaded": "The launcher update has not been downloaded yet.",
      gameRunning: "Close H1Z1 before updating the launcher.",
      notInstalled: (version: string) =>
        `Launcher update ${version} was downloaded but did not install: Windows or your antivirus may have blocked its installer. Download the installer from rotk.app and install it over this one.`,
    },
    settings: {
      notInstalled: "The game is not installed.",
      folderUnavailable: "This folder could not be opened.",
      linkUnavailable: "This link could not be opened.",
      repairNoSource: "This game is used where it already was: there is no other copy to repair it from. Verify its files in Steam, or install the game again.",
      tray: { open: "Open ROTK Launcher", quit: "Quit" },
      notifications: {
        installDone: { title: "ROTK is installed", body: "Come back to the launcher to play." },
        updateReady: { title: "Launcher update ready", body: "Open the launcher to install it." },
      },
    },
    stopGame: {
      title: "Close H1Z1",
      message: "Use this only if the game window is already gone or no longer responds. A match in progress is lost.",
      strayMessage: "H1Z1 from this installation is still running, probably without a window, since an earlier launcher session. Close it? A match in progress is lost.",
      strayClosed: "H1Z1 was closed. Click Play again.",
      strayNotClosed: "Windows refused to close H1Z1: it may be running as administrator. End H1Z1.exe in Task Manager, then click Play again.",
      stalled: "H1Z1 froze while starting, even after the launcher restarted it. Click Play again; if it keeps happening, restart your PC.",
      relaunched: "H1Z1 froze while starting: the launcher closed it and started it again.",
      confirm: "Close H1Z1",
      cancel: "Cancel",
    },
    assets: {
      busy: "An asset synchronization is already in progress.",
      disabled: "Asset synchronization is disabled in the launcher settings.",
    },
    inputProfile: {
      restored: (path: string) =>
        `Your H1Z1 key bindings file (InputProfile_User.xml) was damaged. ROTK restored its last working version and kept the damaged file here: ${path}`,
      reset: (path: string) =>
        `Your H1Z1 key bindings file (InputProfile_User.xml) was damaged and no working version had been saved yet, so H1Z1 uses the default key bindings. The damaged file was kept here: ${path}`,
    },
  },
  fr: {
    unexpectedError: "Une erreur inattendue est survenue.",
    installationCancelled: "Installation annulée.",
    windowUnavailable: "Fenêtre indisponible.",
    selectSourceFirst: "Choisis d’abord le client H1Z1.",
    selectBoth: "Choisis où créer la copie indépendante.",
    destinationNotNeeded: "Ce client isolé peut être utilisé directement.",
    clientInUse: "Ferme H1Z1 avant de modifier son installation.",
    installationInProgress: "Une installation est déjà en cours.",
    driveUnavailable: "Ce disque n’est pas disponible.",
    steamUnavailable: "Steam n’a pas pu être ouvert. Installe H1Z1 (Z1 Battle Royale) depuis ta bibliothèque Steam.",
    clientNotReady: "Le client ROTK n’est pas prêt.",
    identityLocked: "Ferme H1Z1 avant de modifier la clé de compte ROTK.",
    serverLocked: "Ferme H1Z1 avant de changer de serveur ROTK.",
    unknownServer: "Ce serveur ROTK n’est pas disponible dans ce launcher.",
    unknownRole: "Ce mode de lancement ROTK n’est pas pris en charge.",
    keyRequired: "Ajoute la clé launcher de ton compte ROTK avant de jouer.",
    adminKeyRequired: "Ajoute la clé administrateur de ce serveur, ou repasse en mode joueur.",
    unauthorizedLink: "Lien ROTK non autorisé.",
    sourceDialog: {
      title: "Choisir le client H1Z1",
      message: "Un client isolé est utilisé directement. Un client Steam est copié avant d’être configuré par ROTK.",
      button: "Sélectionner ce client",
    },
    destinationDialog: {
      title: "Où créer l’installation ROTK indépendante ?",
      message: (directory: string) => `Le launcher créera un sous-dossier ${directory}.`,
      button: "Installer ROTK ici",
    },
    startupTitle: "ROTK Launcher ne peut pas démarrer",
    startupSafety: "Aucun fichier H1Z1 n’a été modifié.",
    elevation: {
      "check-failed": "Les droits administrateur Windows n’ont pas pu être vérifiés. Le launcher va se fermer. Essaie Exécuter en tant qu’administrateur.",
      "helper-damaged": "Un fichier du launcher est manquant ou endommagé, souvent après une mise à jour interrompue. Le launcher va se fermer. Réinstalle ROTK Launcher par-dessus ton installation actuelle.",
      required: "ROTK Launcher exige les droits administrateur Windows et va se fermer. Utilise Exécuter en tant qu’administrateur pour le démarrer.",
      development: "ROTK Launcher exige les droits administrateur. Démarre le terminal de développement en tant qu’administrateur, puis relance le launcher.",
      "relaunch-failed": "Windows n’a pas pu relancer ROTK Launcher en tant qu’administrateur. Le launcher va se fermer. Essaie Exécuter en tant qu’administrateur.",
    },
    elevationDeclined: {
      message: "ROTK Launcher a besoin des droits administrateur Windows pour vérifier et lancer le jeu. Clique sur Oui dans la fenêtre de Windows qui va s’ouvrir.",
      retry: "Réessayer",
      quit: "Quitter",
    },
    rendererGone: (reason: string) =>
      `Le processus de la fenêtre du launcher s’est arrêté (${reason}). Relance le launcher ; si cela se reproduit, envoie %APPDATA%\\ROTK Launcher\\startup.log à l’équipe ROTK.`,
    launcherError: (id: string, message: string) => `Erreur launcher ${id} : ${message}`,
    update: {
      unavailable: "Les mises à jour ne sont disponibles que depuis le launcher installé.",
      "no-update": "Aucune mise à jour du launcher n’est disponible pour l’instant.",
      "not-downloaded": "La mise à jour du launcher n’a pas encore été téléchargée.",
      gameRunning: "Ferme H1Z1 avant de mettre à jour le launcher.",
      notInstalled: (version: string) =>
        `La mise à jour ${version} du launcher a été téléchargée mais ne s’est pas installée : Windows ou ton antivirus a peut-être bloqué son installateur. Télécharge l’installateur sur rotk.app et installe-le par-dessus.`,
      required: "Mets à jour le launcher ROTK avant de jouer.",
    },
    settings: {
      notInstalled: "Le jeu n’est pas installé.",
      folderUnavailable: "Ce dossier n’a pas pu être ouvert.",
      linkUnavailable: "Ce lien n’a pas pu être ouvert.",
      repairNoSource: "Ce jeu est utilisé là où il était déjà : il n’y a pas d’autre copie pour le réparer. Vérifie ses fichiers dans Steam, ou réinstalle le jeu.",
      tray: { open: "Ouvrir ROTK Launcher", quit: "Quitter" },
      notifications: {
        installDone: { title: "ROTK est installé", body: "Reviens sur le launcher pour jouer." },
        updateReady: { title: "Mise à jour du launcher prête", body: "Ouvre le launcher pour l’installer." },
      },
    },
    stopGame: {
      title: "Fermer H1Z1",
      message: "À utiliser seulement si la fenêtre du jeu a déjà disparu ou ne répond plus. Une partie en cours sera perdue.",
      strayMessage: "Le H1Z1 de cette installation tourne encore, sans doute sans fenêtre, depuis une session précédente du launcher. Le fermer ? Une partie en cours sera perdue.",
      strayClosed: "H1Z1 a été fermé. Clique de nouveau sur Jouer.",
      strayNotClosed: "Windows a refusé de fermer H1Z1 : il tourne peut-être en administrateur. Termine H1Z1.exe dans le Gestionnaire des tâches, puis clique de nouveau sur Jouer.",
      stalled: "H1Z1 est resté bloqué au démarrage, même après sa relance par le launcher. Clique de nouveau sur Jouer ; si ça recommence, redémarre ton PC.",
      relaunched: "H1Z1 est resté bloqué au démarrage : le launcher l’a fermé puis relancé.",
      confirm: "Fermer H1Z1",
      cancel: "Annuler",
    },
    assets: {
      busy: "Une synchronisation des assets est déjà en cours.",
      disabled: "La synchronisation des assets est désactivée dans les réglages du launcher.",
    },
    inputProfile: {
      restored: (path: string) =>
        `Ton profil de touches H1Z1 (InputProfile_User.xml) était endommagé. ROTK a restauré sa dernière version valide et a gardé le fichier endommagé ici : ${path}`,
      reset: (path: string) =>
        `Ton profil de touches H1Z1 (InputProfile_User.xml) était endommagé et aucune version valide n’avait encore été sauvegardée : H1Z1 utilise donc les touches par défaut. Le fichier endommagé a été gardé ici : ${path}`,
    },
  },
  zh: {
    driveUnavailable: "此磁盘不可用。",
    unexpectedError: "出现了意外错误。",
    installationCancelled: "安装已取消。",
    windowUnavailable: "启动器窗口不可用。",
    selectSourceFirst: "请先选择 H1Z1 客户端。",
    selectBoth: "请选择 ROTK 副本的安装位置。",
    destinationNotNeeded: "这个客户端可以直接使用，无需复制。",
    clientInUse: "请先关闭 H1Z1，再修改安装。",
    installationInProgress: "已有安装正在进行。",
    steamUnavailable: "无法打开 Steam。请从 Steam 游戏库安装 H1Z1（Z1 Battle Royale）。",
    clientNotReady: "ROTK 客户端尚未就绪。",
    identityLocked: "请先关闭 H1Z1，再修改 ROTK 账号密钥。",
    serverLocked: "请先关闭 H1Z1，再切换 ROTK 服务器。",
    unknownServer: "此启动器不支持这个 ROTK 服务器。",
    unknownRole: "不支持这种 ROTK 启动模式。",
    keyRequired: "开始游戏前，请先添加你账号里的 ROTK 启动器密钥。",
    adminKeyRequired: "请添加此服务器的管理员密钥，或切换回玩家模式。",
    unauthorizedLink: "不允许打开这个链接。",
    sourceDialog: {
      title: "选择 H1Z1 客户端",
      message: "不在 Steam 目录里的客户端会直接使用；Steam 里的客户端会先复制一份，再由 ROTK 配置。",
      button: "选择此客户端",
    },
    destinationDialog: {
      title: "ROTK 要安装到哪里？",
      message: (directory: string) => `启动器会在这里创建一个 ${directory} 子文件夹。`,
      button: "安装到这里",
    },
    startupTitle: "ROTK 启动器无法启动",
    startupSafety: "H1Z1 的游戏文件没有被改动。",
    elevation: {
      "check-failed": "无法确认 Windows 管理员权限。启动器即将关闭。请尝试“以管理员身份运行”。",
      "helper-damaged": "启动器的某个文件缺失或已损坏，通常是更新被中断所致。启动器即将关闭。请在当前安装上重新安装 ROTK 启动器。",
      required: "ROTK 启动器需要 Windows 管理员权限，即将关闭。请使用“以管理员身份运行”来启动。",
      development: "ROTK 启动器需要管理员权限。请以管理员身份打开开发终端，然后重新运行启动器。",
      "relaunch-failed": "Windows 无法以管理员身份重新启动 ROTK 启动器。启动器即将关闭。请尝试“以管理员身份运行”。",
    },
    elevationDeclined: {
      message: "ROTK 启动器需要 Windows 管理员权限来检查并启动游戏。请在弹出的 Windows 窗口中点击“是”。",
      retry: "重试",
      quit: "退出",
    },
    rendererGone: (reason: string) =>
      `启动器窗口进程已停止（${reason}）。请重启启动器；如果再次出现，请把 %APPDATA%\\ROTK Launcher\\startup.log 发给 ROTK 团队。`,
    launcherError: (id: string, message: string) => `启动器错误 ${id}：${message}`,
    update: {
      required: "开始游戏前，请先更新 ROTK 启动器。",
      unavailable: "只有安装版启动器才能自动更新。",
      "no-update": "暂时没有启动器更新。",
      "not-downloaded": "启动器更新还没有下载完成。",
      gameRunning: "请先关闭 H1Z1，再更新启动器。",
      notInstalled: (version: string) =>
        `启动器更新 ${version} 已下载但未能安装：Windows 或杀毒软件可能拦截了安装程序。请在 rotk.app 下载安装程序并覆盖安装。`,
    },
    settings: {
      notInstalled: "游戏尚未安装。",
      folderUnavailable: "无法打开此文件夹。",
      linkUnavailable: "无法打开此链接。",
      repairNoSource: "此游戏在原位置直接使用：没有其他副本可用于修复。请在 Steam 中验证文件，或重新安装游戏。",
      tray: { open: "打开 ROTK Launcher", quit: "退出" },
      notifications: {
        installDone: { title: "ROTK 已安装", body: "回到启动器即可开始游戏。" },
        updateReady: { title: "启动器更新已就绪", body: "打开启动器即可安装。" },
      },
    },
    stopGame: {
      title: "关闭 H1Z1",
      message: "仅在游戏窗口已消失或无响应时使用。正在进行的对局将会丢失。",
      strayMessage: "此安装的 H1Z1 自上次启动器会话起仍在运行（可能没有窗口）。要关闭它吗？正在进行的对局将会丢失。",
      strayClosed: "H1Z1 已关闭。请再次点击开始游戏。",
      strayNotClosed: "Windows 拒绝关闭 H1Z1：它可能正以管理员身份运行。请在任务管理器中结束 H1Z1.exe，然后再次点击开始游戏。",
      stalled: "H1Z1 启动时卡住，启动器自动重启后仍然如此。请再次点击开始游戏；如果反复出现，请重启电脑。",
      relaunched: "H1Z1 启动时卡住：启动器已将其关闭并重新启动。",
      confirm: "关闭 H1Z1",
      cancel: "取消",
    },
    assets: {
      busy: "资源正在同步中。",
      disabled: "资源同步已在启动器设置中关闭。",
    },
    inputProfile: {
      restored: (path: string) =>
        `按键配置文件（InputProfile_User.xml）已损坏。已恢复上次可用的按键设置。损坏的文件保存在：${path}`,
      reset: (path: string) =>
        `按键配置文件（InputProfile_User.xml）已损坏，且没有可用的备份，已改用默认按键。损坏的文件保存在：${path}`,
    },
  },
} as const;

export const ENGLISH_ERRORS = new Map<string, string>([
  ["Une erreur inattendue est survenue.", "An unexpected error occurred."],
  ["Installation annulée.", "Installation cancelled."],
  ["Ce dossier n’est pas l’installation ROTK de ce launcher : rien n’a été supprimé.", "This folder is not this launcher’s ROTK installation: nothing was deleted."],
  ["Installation annulée", "Installation cancelled."],
  ["Impossible de résoudre le disque de destination.", "The destination drive could not be resolved."],
  ["Le chemin doit être absolu.", "The path must be absolute."],
  ["Les chemins réseau et chemins de périphérique ne sont pas acceptés.", "Network and device paths are not allowed."],
  ["Le chemin contient un flux de fichier Windows non autorisé.", "The path contains an unauthorized Windows alternate data stream."],
  ["Le dossier source H1Z1 est introuvable.", "The H1Z1 source folder could not be found."],
  ["Une jonction ou un lien symbolique ne peut pas servir d’installation ROTK.", "A junction or symbolic link cannot be used as the ROTK installation."],
  ["La racine d’un disque ne peut pas servir directement d’installation ROTK.", "A drive root cannot be used directly as the ROTK installation."],
  ["La source Steam et l’installation ROTK doivent être dans deux arbres distincts.", "The Steam source and ROTK installation must be in separate directory trees."],
  ["Le jeu ne peut pas être placé dans le dossier de ROTK Launcher : chaque mise à jour ou désinstallation du launcher supprime ce dossier. Place le jeu ailleurs, par exemple dans C:\\Games\\ROTK.", "The game cannot be placed in the ROTK Launcher folder: every launcher update or uninstall deletes that folder. Put the game somewhere else, for example in C:\\Games\\ROTK."],
  ["Le dossier temporaire de copie n’est pas sûr.", "The temporary copy directory is not safe."],
  ["Le dossier source contient un nombre anormal de fichiers.", "The source folder contains an unusually large number of files."],
  ["Le dossier ROTK choisi contient déjà d’autres fichiers. Choisis un dossier vide.", "The chosen ROTK folder already contains other files. Choose an empty folder."],
  ["H1Z1.exe a disparu pendant l’analyse du client.", "H1Z1.exe disappeared while the client was being scanned."],
  ["L’installation ROTK est incomplète : son marqueur est introuvable.", "The ROTK installation is incomplete: its marker is missing."],
  ["Le jeu était installé dans le dossier de ROTK Launcher, que chaque mise à jour ou désinstallation du launcher supprime. Si tu l’as déplacé, sélectionne-le à son nouvel emplacement ; sinon, réinstalle-le ailleurs, par exemple dans C:\\Games\\ROTK.", "The game was installed in the ROTK Launcher folder, which every launcher update or uninstall deletes. If you moved it, select it at its new location; otherwise install it again somewhere else, for example in C:\\Games\\ROTK."],
  ["L’installation ROTK ne correspond plus à celle enregistrée par le launcher.", "The ROTK installation no longer matches the one saved by the launcher."],
  ["H1Z1.exe est introuvable dans l’installation ROTK.", "H1Z1.exe could not be found in the ROTK installation."],
  ["H1Z1 est déjà lancé depuis cette installation.", "H1Z1 is already running from this installation."],
  ["Installe d’abord le client ROTK.", "Install the ROTK client first."],
  ["Windows n’a pas retourné l’identifiant du processus H1Z1.", "Windows did not return an H1Z1 process identifier."],
  ["Cette version de H1Z1 n’est pas compatible avec le patch crouch ROTK obligatoire. Vérifie les fichiers du jeu dans Steam puis réessaie.", "This H1Z1 version is not compatible with the mandatory ROTK crouch patch. Verify the game files in Steam and try again."],
  ["Cette version de H1Z1 n’est pas compatible avec le patch sprint ROTK. Vérifie les fichiers du jeu dans Steam puis réessaie.", "This H1Z1 version is not compatible with the ROTK sprint patch. Verify the game files in Steam and try again."],
  ["Le patch sprint ROTK embarqué est absent ou modifié. Ton antivirus l’a peut-être mis en quarantaine : restaure-le depuis Sécurité Windows ou réinstalle le launcher.", "The bundled ROTK sprint patch is missing or modified. Your antivirus may have quarantined it: restore it from Windows Security or reinstall the launcher."],
  ["Le patch sprint ROTK n’a pas pu être installé. Ferme H1Z1 puis réessaie.", "The ROTK sprint patch could not be installed. Close H1Z1 and try again."],
  ["Le patch sprint ROTK n’a pas pu être supprimé. Ferme H1Z1 puis réessaie.", "The ROTK sprint patch could not be removed. Close H1Z1 and try again."],
  ["Le marqueur du patch sprint ROTK n’a pas pu être écrit. Ferme H1Z1 puis réessaie.", "The ROTK sprint patch marker could not be written. Close H1Z1 and try again."],
  ["Un dinput8.dll inconnu est présent dans le client ROTK. Supprime-le ou réimporte un client propre.", "An unknown dinput8.dll is present in the ROTK client. Remove it or import a clean client again."],
  ["Le proxy vocal ROTK embarqué est absent ou modifié. Ton antivirus l’a peut-être mis en quarantaine : restaure-le depuis Sécurité Windows ou réinstalle le launcher.", "The bundled ROTK voice proxy is missing or modified. Your antivirus may have quarantined it: restore it from Windows Security or reinstall the launcher."],
  ["Le runtime Vivox 5 embarqué est absent ou modifié. Ton antivirus l’a peut-être mis en quarantaine : restaure-le depuis Sécurité Windows ou réinstalle le launcher.", "The bundled Vivox 5 runtime is missing or modified. Your antivirus may have quarantined it: restore it from Windows Security or reinstall the launcher."],
  ["Le SDK Vivox historique est introuvable.", "The legacy Vivox SDK could not be found."],
  ["La version Vivox 5 attendue est absente du client H1Z1.", "The required Vivox 5 version is missing from the H1Z1 client."],
  ["Le SDK Vivox actif est inconnu; vérifie les fichiers H1Z1.", "The active Vivox SDK is unknown. Verify the H1Z1 files."],
  ["La sauvegarde du SDK Vivox historique est invalide.", "The legacy Vivox SDK backup is invalid."],
  ["Le proxy vocal ROTK n'a pas été copié correctement.", "The ROTK voice proxy was not copied correctly."],
  ["Le patch crouch ROTK obligatoire n'a pas été activé correctement.", "The mandatory ROTK crouch patch was not activated correctly."],
  ["Le shim Steam ROTK embarqué est absent ou modifié. Ton antivirus l’a peut-être mis en quarantaine : restaure-le depuis Sécurité Windows ou réinstalle le launcher.", "The bundled ROTK Steam shim is missing or modified. Your antivirus may have quarantined it: restore it from Windows Security or reinstall the launcher."],
  ["Le shim Steam ROTK n'a pas été copié correctement.", "The ROTK Steam shim was not copied correctly."],
  ["Le flux d’assets ROTK est indisponible. Vérifie ta connexion puis réessaie.", "The ROTK asset feed is unavailable. Check your connection and try again."],
  ["Trop de redirections pendant le téléchargement des assets.", "Too many redirects while downloading assets."],
  ["Téléchargement d’assets refusé (redirection invalide).", "Asset download refused (invalid redirect)."],
]);

const FRENCH_ERRORS = new Map<string, string>([
  ["Invalid ROTK session identity", "L’identité de session ROTK est invalide."],
  ["Invalid ROTK player key", "La clé joueur ROTK est invalide."],
  ["Secure ROTK key storage is unavailable on this Windows account", "Le stockage Windows sécurisé de la clé ROTK est indisponible sur ce compte."],
  ["Unsupported launcher locale", "Langue du launcher non prise en charge."],
  ["Unknown ROTK server", "Serveur ROTK inconnu."],
  ["Unknown ROTK launch role", "Mode de lancement ROTK inconnu."],
  ["Unknown ROTK launch profile", "Profil de lancement ROTK inconnu."],
  ["The ROTK launcher key was rejected", "La clé launcher ROTK a été refusée. Recopie-la depuis ton compte sur le site."],
  ["Too many ROTK authentication attempts. Wait a moment and try again", "Trop de tentatives de connexion ROTK. Attends un peu puis réessaie."],
  ["The ROTK account service is temporarily unavailable", "Le service de compte ROTK est momentanément indisponible. Réessaie dans quelques minutes."],
  ["The ROTK account service refused the launch request", "Le service de compte ROTK a refusé le lancement."],
  ["The game files do not match the official ROTK installation. Use Verify files, then try again.", "Les fichiers du jeu ne correspondent pas à l’installation ROTK officielle. Utilise « Vérifier les fichiers », puis réessaie."],
  ["The ROTK server could not validate the game file check this time. Click Play again.", "Le serveur ROTK n’a pas pu valider la vérification des fichiers cette fois-ci. Clique de nouveau sur Jouer."],
  ["This ROTK account is not ready to play yet. Sign in on the ROTK website, then try again.", "Ce compte ROTK n’est pas encore prêt. Connecte-toi sur le site ROTK, puis réessaie."],
  ["Unable to reach the ROTK integrity service", "Impossible de joindre le service de vérification ROTK. Vérifie ta connexion."],
  ["The ROTK integrity service is temporarily unavailable", "Le service de vérification ROTK est momentanément indisponible."],
  ["Too many ROTK integrity checks. Wait a moment and try again", "Trop de vérifications ROTK. Attends un peu puis réessaie."],
]);

// Why attestation could not run, quoted inside the "could not verify" message.
const FRENCH_ATTESTATION_REASONS = new Map<string, string>([
  ["Unable to reach the ROTK integrity service", "le service de vérification ROTK est injoignable."],
  ["the integrity service could not be reached", "le service de vérification ROTK est injoignable."],
  ["Invalid response from the ROTK integrity service", "le service de vérification ROTK a renvoyé une réponse invalide."],
  ["The ROTK integrity service is temporarily unavailable", "le service de vérification ROTK est momentanément indisponible."],
  ["Too many ROTK integrity checks. Wait a moment and try again", "trop de vérifications ROTK, attends un peu."],
]);

const FRENCH_NETWORK_CAUSES = new Map<string, string>([
  ["timeout", "délai dépassé"],
  ["cancelled", "annulé"],
]);

const DYNAMIC_FRENCH_ERRORS: Array<[RegExp, (match: RegExpMatchArray) => string]> = [
  [/^This launcher version is too old to verify the game files\. Update the launcher\.(?: Required version: (.+)\.)?$/, (match) => `Cette version du launcher n’est pas acceptée par le serveur. Mets le launcher à jour${match[1] ? ` (version attendue : ${match[1]})` : ""}.`],
  [/^Unable to reach the ROTK account service(?: \((.+)\))?$/, (match) => `Impossible de joindre le service de compte ROTK${match[1] ? ` (${FRENCH_NETWORK_CAUSES.get(match[1]) ?? match[1]})` : ""}. Vérifie ta connexion, ton pare-feu ou ton antivirus.`],
  [/^Invalid response from the ROTK account service(?: \(HTTP (\d+)\))?$/, (match) => `Réponse invalide du service de compte ROTK${match[1] ? ` (HTTP ${match[1]})` : ""}. Réessaie dans quelques minutes.`],
  // ponytail: an unlisted reason falls back to a generic French one; the English detail stays in the console log.
  [/^ROTK could not verify your game files: (.+?)\.? Check your connection and try again\.$/, (match) => `ROTK n’a pas pu vérifier tes fichiers de jeu : ${FRENCH_ATTESTATION_REASONS.get(match[1]) ?? "la vérification n’a pas pu aboutir."} Vérifie ta connexion puis réessaie.`],
  [/^This ROTK account is suspended until (.+?)\.(?: Reason: (.+))?$/, (match) => `Ce compte ROTK est suspendu jusqu’au ${match[1]}.${match[2] ? ` Raison : ${match[2]}` : ""}`],
  [/^This ROTK account is permanently banned\.(?: Reason: (.+))?$/, (match) => `Ce compte ROTK est banni définitivement.${match[1] ? ` Raison : ${match[1]}` : ""}`],
];

const DYNAMIC_ENGLISH_ERRORS: Array<[RegExp, (match: RegExpMatchArray) => string]> = [
  [/^Steam a installé une version de H1Z1 que ROTK ne prend pas encore en charge\. .+ Commande : (download_depot [\d ]+)$/, (match) => `Steam installed an H1Z1 version ROTK does not support yet. Open the Steam console (steam://open/console), paste the command at the end of this message, press Enter, wait for “Depot download complete”, then try again. Command: ${match[1]}`],
  [/^H1Z1 s’est fermé pendant son initialisation \(code Windows (.+?)\)\.(?: Windows a bloqué .+)?$/, (match) => `H1Z1 closed during initialization (Windows code ${match[1] === "inconnu" ? "unknown" : match[1]}).${gameExitHint(match[1], "en")}`],
  [/^H1Z1 s’est fermé (\d+) s après son lancement \(code Windows (.+?)\)\.(?: Windows a bloqué .+?)? Si tu ne l’as pas fermé toi-même, relance le jeu ; si ça recommence, Debug \(dans les réglages\) permet d’envoyer un rapport à ROTK\.$/, (match) => `H1Z1 closed ${match[1]} s after it started (Windows code ${match[2] === "inconnu" ? "unknown" : match[2]}).${gameExitHint(match[2], "en")} If you did not close it yourself, start the game again; if it happens again, Debug (in the settings) lets you send a report to ROTK.`],
  [/^Client H1Z1 incomplet : (.+) est introuvable\.$/, (match) => `Incomplete H1Z1 client: ${match[1]} could not be found.`],
  [/^Un fichier du launcher est absent : (.+)\. Ton antivirus l’a peut-être mis en quarantaine : restaure-le depuis Sécurité Windows ou réinstalle le launcher\.$/, (match) => `A launcher file is missing: ${match[1]}. Your antivirus may have quarantined it: restore it from Windows Security or reinstall the launcher.`],
  [/^ROTK ne peut pas jouer depuis un dossier « (.+) »\. Choisis un emplacement indépendant de Steam\.$/, (match) => `ROTK cannot run from a “${match[1]}” folder. Choose a location outside Steam.`],
  [/^Cet emplacement renvoie physiquement vers « (.+) » et ne peut pas être utilisé\.$/, (match) => `This location physically resolves to “${match[1]}” and cannot be used.`],
  [/^Le client source contient une jonction non sûre : (.+)$/, (match) => `The source client contains an unsafe junction: ${match[1]}`],
  [/^Type de fichier source non pris en charge : (.+)$/, (match) => `Unsupported source file type: ${match[1]}`],
  [/^Espace disque insuffisant : (.+) Go sont nécessaires\.$/, (match) => `Not enough disk space: ${match[1]} GB is required.`],
  [/^Espace disque insuffisant pour les assets : (.+) Go sont nécessaires\.$/, (match) => `Not enough disk space for the assets: ${match[1]} GB is required.`],
  [/^La taille copiée de (.+) ne correspond pas à la source\.$/, (match) => `The copied size of ${match[1]} does not match the source.`],
  [/^La copie de (.+) ne correspond pas à la source\.$/, (match) => `The copy of ${match[1]} does not match the source.`],
  [/^Le fichier source (.+) a changé pendant la copie\.$/, (match) => `The source file ${match[1]} changed during the copy.`],
  [/^Erreur launcher ([a-f0-9]+) : (.+)$/, (match) => `Launcher error ${match[1]}: ${match[2]}`],
  [/^Le runtime Microsoft Visual C\+\+ x64 nécessaire à ROTK est absent de ce PC \((\S+) introuvable\)\. Installe-le depuis (\S+) puis réessaie\.$/, (match) => `The Microsoft Visual C++ x64 runtime ROTK needs is missing from this PC (${match[1]} not found). Install it from ${match[2]} and try again.`],
  [/^Le runtime Microsoft Visual C\+\+ x64 de ce PC est trop ancien \((\S+) (\S+), minimum (\S+)\) : H1Z1 se fermerait au démarrage\. Installe la dernière version depuis (\S+) puis réessaie\.$/, (match) => `The Microsoft Visual C++ x64 runtime on this PC is too old (${match[1]} ${match[2]}, minimum ${match[3]}): H1Z1 would close as soon as it starts. Install the latest version from ${match[4]} and try again.`],
  [/^Le dossier du jeu contient une ancienne copie de (\S+) \((\S+), minimum (\S+)\) : H1Z1 se fermerait au démarrage\. Supprime (.+) puis réessaie\.$/, (match) => `The game folder contains an old copy of ${match[1]} (${match[2]}, minimum ${match[3]}): H1Z1 would close as soon as it starts. Delete ${match[4]} and try again.`],
  [/^Le fichier (.+) a changé après la vérification des fichiers du jeu\. Relance le jeu ; si ça recommence, un autre programme modifie peut-être le dossier du jeu\.$/, (match) => `The file ${match[1]} changed after the game files were checked. Play again; if this happens again, another program may be changing the game folder.`],
  [/^Manifeste d’assets invalide : (.+)\.$/, (match) => `Invalid asset manifest: ${match[1]}.`],
  [/^Archive d’assets invalide : (.+)\.$/, (match) => `Invalid asset archive: ${match[1]}.`],
  [/^L’asset (.+) est corrompu \(empreinte SHA-256 inattendue\)\.$/, (match) => `The ${match[1]} asset is corrupted (unexpected SHA-256 fingerprint).`],
  [/^L’asset (.+) dépasse la taille annoncée\.$/, (match) => `The ${match[1]} asset exceeds its declared size.`],
  [/^Le téléchargement de l’asset (.+) s’est interrompu\.$/, (match) => `The download of the ${match[1]} asset was interrupted.`],
  [/^Hôte de téléchargement d’assets non autorisé : (.+)\.$/, (match) => `Asset download host not allowed: ${match[1]}.`],
  [/^Téléchargement d’assets refusé \(HTTP (\d+)\)\.$/, (match) => `Asset download refused (HTTP ${match[1]}).`],
  [/^Erreur système \(([^)]+)\)\.$/, (match) => `System error (${match[1]}).`],
  [/^Erreur système \(([^)]+)\) : (.+)\.$/, (match) => `System error (${match[1]}): ${match[2]}.`],
  [/^Un fichier du launcher a disparu : (.+)\. Ton antivirus l’a probablement mis en quarantaine : restaure-le depuis Sécurité Windows ou réinstalle le launcher\.$/, (match) => `A launcher file is missing: ${match[1]}. Your antivirus probably quarantined it: restore it from Windows Security or reinstall the launcher.`],
  [/^Accès refusé au fichier (.+) \(([^)]+)\) : droits insuffisants, antivirus ou fichier utilisé par un autre programme\. Réessaie, vérifie les droits du dossier ou ajoute le dossier ROTK aux exclusions de l’antivirus\.$/, (match) => `Access denied to ${match[1]} (${match[2]}): missing permissions, antivirus or file in use by another program. Try again, check the folder permissions or add the ROTK folder to your antivirus exclusions.`],
  [/^Disque plein pendant l’écriture de (.+)\. Libère de l’espace puis réessaie\.$/, (match) => `Disk full while writing ${match[1]}. Free some space and try again.`],
  [/^Fichier introuvable : (.+)\.$/, (match) => `File not found: ${match[1]}.`],
];

/** Hint the launcher adds after the Windows code of a closed game: 0xC0E90002 is an App Control block. */
function gameExitHint(code: string, locale: "en" | "zh"): string {
  if (code !== "0xC0E90002") return "";
  return locale === "en"
    ? " Windows blocked a game file with an App Control policy: check Smart App Control in Windows Security > App & browser control."
    : "Windows 的应用控制策略阻止了一个游戏文件：请在“Windows 安全中心 > 应用和浏览器控制”中检查“智能应用控制”。";
}

export const CHINESE_ERRORS = new Map<string, string>([
  ["The ROTK launcher key was rejected", "ROTK 启动器密钥无效，请到网站账号页面重新复制。"],
  ["Too many ROTK authentication attempts. Wait a moment and try again", "登录尝试次数过多，请稍后再试。"],
  ["The ROTK account service is temporarily unavailable", "ROTK 账号服务暂时不可用，请几分钟后重试。"],
  ["The ROTK account service refused the launch request", "ROTK 账号服务拒绝了本次启动。"],
  ["The game files do not match the official ROTK installation. Use Verify files, then try again.", "游戏文件与 ROTK 官方版本不一致。请点击“验证文件”后重试。"],
  ["The ROTK server could not validate the game file check this time. Click Play again.", "ROTK 服务器这次未能确认游戏文件校验结果。请再次点击开始游戏。"],
  ["This ROTK account is not ready to play yet. Sign in on the ROTK website, then try again.", "此 ROTK 账号还不能进入游戏。请先登录 ROTK 网站，然后重试。"],
  ["Unable to reach the ROTK integrity service", "无法连接 ROTK 校验服务，请检查网络。"],
  ["The ROTK integrity service is temporarily unavailable", "ROTK 校验服务暂时不可用。"],
  ["Too many ROTK integrity checks. Wait a moment and try again", "校验请求过于频繁，请稍后再试。"],
  ["Installation annulée.", "安装已取消。"],
  ["Ce dossier n’est pas l’installation ROTK de ce launcher : rien n’a été supprimé.", "此文件夹不是本启动器的 ROTK 安装：未删除任何内容。"],
  ["H1Z1 est déjà lancé depuis cette installation.", "H1Z1 正在运行，请先关闭游戏。"],
  ["Le flux d’assets ROTK est indisponible. Vérifie ta connexion puis réessaie.", "无法连接 ROTK 资源服务器，请检查网络后重试。"],
  ["Installe d’abord le client ROTK.", "请先安装 ROTK 客户端。"],
  ["L’installation ROTK est incomplète : son marqueur est introuvable.", "ROTK 安装不完整，请重新安装。"],
  ["Le jeu ne peut pas être placé dans le dossier de ROTK Launcher : chaque mise à jour ou désinstallation du launcher supprime ce dossier. Place le jeu ailleurs, par exemple dans C:\\Games\\ROTK.", "游戏不能放在 ROTK Launcher 文件夹内：每次更新或卸载启动器都会删除该文件夹。请把游戏放到其他位置，例如 C:\\Games\\ROTK。"],
  ["Le jeu était installé dans le dossier de ROTK Launcher, que chaque mise à jour ou désinstallation du launcher supprime. Si tu l’as déplacé, sélectionne-le à son nouvel emplacement ; sinon, réinstalle-le ailleurs, par exemple dans C:\\Games\\ROTK.", "游戏之前安装在 ROTK Launcher 文件夹内，而每次更新或卸载启动器都会删除该文件夹。如果你已移动游戏，请在新位置重新选择它；否则请把游戏重新安装到其他位置，例如 C:\\Games\\ROTK。"],
  ["This launcher version is too old to verify the game files. Update the launcher.", "服务器不接受当前版本的启动器，请先更新启动器。"],
  ["Unable to reach the ROTK account service", "无法连接 ROTK 账号服务。请检查网络、防火墙或杀毒软件设置。"],
  ["Invalid response from the ROTK account service", "ROTK 账号服务返回异常，请几分钟后重试。"],
]);

const DYNAMIC_CHINESE_ERRORS: Array<[RegExp, (match: RegExpMatchArray) => string]> = [
  [/^Steam a installé une version de H1Z1 que ROTK ne prend pas encore en charge\. .+ Commande : (download_depot [\d ]+)$/, (match) => `Steam 安装了 ROTK 暂不支持的 H1Z1 版本。请打开 Steam 控制台（steam://open/console），粘贴本消息末尾的命令并回车，等待出现“Depot download complete”后重试。命令：${match[1]}`],
  [/^Espace disque insuffisant : (.+) Go sont nécessaires\.$/, (match) => `磁盘空间不足，需要 ${match[1]} GB。`],
  [/^Le runtime Microsoft Visual C\+\+ x64 nécessaire à ROTK est absent de ce PC \((\S+) introuvable\)\. Installe-le depuis (\S+) puis réessaie\.$/, (match) => `此电脑缺少 ROTK 所需的 Microsoft Visual C++ x64 运行库（找不到 ${match[1]}）。请从 ${match[2]} 安装后重试。`],
  [/^Le runtime Microsoft Visual C\+\+ x64 de ce PC est trop ancien \((\S+) (\S+), minimum (\S+)\) : H1Z1 se fermerait au démarrage\. Installe la dernière version depuis (\S+) puis réessaie\.$/, (match) => `此电脑的 Microsoft Visual C++ x64 运行库版本过旧（${match[1]} ${match[2]}，最低要求 ${match[3]}），H1Z1 会在启动时关闭。请从 ${match[4]} 安装最新版本后重试。`],
  [/^Le dossier du jeu contient une ancienne copie de (\S+) \((\S+), minimum (\S+)\) : H1Z1 se fermerait au démarrage\. Supprime (.+) puis réessaie\.$/, (match) => `游戏文件夹中有旧版 ${match[1]}（${match[2]}，最低要求 ${match[3]}），H1Z1 会在启动时关闭。请删除 ${match[4]} 后重试。`],
  [/^Le fichier (.+) a changé après la vérification des fichiers du jeu\. Relance le jeu ; si ça recommence, un autre programme modifie peut-être le dossier du jeu\.$/, (match) => `游戏文件校验完成后，${match[1]} 发生了变化。请重新启动游戏；如果再次出现，可能有其他程序正在修改游戏文件夹。`],
  [/^Client H1Z1 incomplet : (.+) est introuvable\.$/, (match) => `H1Z1 客户端不完整：找不到 ${match[1]}。请在 Steam 中验证游戏文件完整性。`],
  [/^Téléchargement d’assets refusé \(HTTP (\d+)\)\.$/, (match) => `资源下载失败（HTTP ${match[1]}），请稍后重试。`],
  [/^ROTK could not verify your game files: (.+) Check your connection and try again\.$/, (match) => `ROTK 无法验证你的游戏文件：${localizeServiceError(match[1], "zh")} 请检查网络后重试。`],
  [/^This ROTK account is suspended until (.+?)\.(?: Reason: (.+))?$/, (match) => `此 ROTK 账号已被封禁至 ${match[1]}。${match[2] ? `原因：${match[2]}` : ""}`],
  [/^This ROTK account is permanently banned\.(?: Reason: (.+))?$/, (match) => `此 ROTK 账号已被永久封禁。${match[1] ? `原因：${match[1]}` : ""}`],
  [/^H1Z1 s’est fermé pendant son initialisation \(code Windows (.+?)\)\.(?: Windows a bloqué .+)?$/, (match) => `H1Z1 在初始化时关闭（Windows 代码 ${match[1] === "inconnu" ? "未知" : match[1]}）。${gameExitHint(match[1], "zh")}`],
  [/^H1Z1 s’est fermé (\d+) s après son lancement \(code Windows (.+?)\)\.(?: Windows a bloqué .+?)? Si tu ne l’as pas fermé toi-même, relance le jeu ; si ça recommence, Debug \(dans les réglages\) permet d’envoyer un rapport à ROTK\.$/, (match) => `H1Z1 在启动 ${match[1]} 秒后关闭（Windows 代码 ${match[2] === "inconnu" ? "未知" : match[2]}）。${gameExitHint(match[2], "zh")}如果不是你自己关闭的，请重新启动游戏；如果再次发生，可以通过设置中的“调试”向 ROTK 发送报告。`],
];

// Chinese for the French source messages that only had an English entry.
const SECURITY_HINT_ZH = "杀毒软件可能已将其隔离：请在 Windows 安全中心中恢复，或重新安装启动器。";
const CHINESE_ERRORS_EXTRA: Array<[string, string]> = [
  ["Une erreur inattendue est survenue.", "发生了意外错误。"],
  ["Installation annulée", "安装已取消。"],
  ["Impossible de résoudre le disque de destination.", "无法识别目标磁盘。"],
  ["Le chemin doit être absolu.", "路径必须是绝对路径。"],
  ["Les chemins réseau et chemins de périphérique ne sont pas acceptés.", "不支持网络路径和设备路径。"],
  ["Le chemin contient un flux de fichier Windows non autorisé.", "路径包含不允许的 Windows 备用数据流。"],
  ["Le dossier source H1Z1 est introuvable.", "找不到 H1Z1 源文件夹。"],
  ["Une jonction ou un lien symbolique ne peut pas servir d’installation ROTK.", "目录联接或符号链接不能用作 ROTK 安装位置。"],
  ["La racine d’un disque ne peut pas servir directement d’installation ROTK.", "磁盘根目录不能直接用作 ROTK 安装位置。"],
  ["La source Steam et l’installation ROTK doivent être dans deux arbres distincts.", "Steam 源目录和 ROTK 安装目录必须位于两个互不包含的目录树中。"],
  ["Le dossier temporaire de copie n’est pas sûr.", "临时复制文件夹不安全。"],
  ["Le dossier source contient un nombre anormal de fichiers.", "源文件夹中的文件数量异常多。"],
  ["Le dossier ROTK choisi contient déjà d’autres fichiers. Choisis un dossier vide.", "所选的 ROTK 文件夹中已有其他文件。请选择一个空文件夹。"],
  ["H1Z1.exe a disparu pendant l’analyse du client.", "扫描客户端时 H1Z1.exe 消失了。"],
  ["L’installation ROTK ne correspond plus à celle enregistrée par le launcher.", "ROTK 安装与启动器记录的安装不再一致。"],
  ["H1Z1.exe est introuvable dans l’installation ROTK.", "在 ROTK 安装中找不到 H1Z1.exe。"],
  ["Windows n’a pas retourné l’identifiant du processus H1Z1.", "Windows 没有返回 H1Z1 的进程标识符。"],
  ["Cette version de H1Z1 n’est pas compatible avec le patch crouch ROTK obligatoire. Vérifie les fichiers du jeu dans Steam puis réessaie.", "此 H1Z1 版本与 ROTK 必需的蹲下补丁不兼容。请在 Steam 中验证游戏文件完整性后重试。"],
  ["Cette version de H1Z1 n’est pas compatible avec le patch sprint ROTK. Vérifie les fichiers du jeu dans Steam puis réessaie.", "此 H1Z1 版本与 ROTK 冲刺补丁不兼容。请在 Steam 中验证游戏文件完整性后重试。"],
  ["Le patch sprint ROTK embarqué est absent ou modifié. Ton antivirus l’a peut-être mis en quarantaine : restaure-le depuis Sécurité Windows ou réinstalle le launcher.", `内置的 ROTK 冲刺补丁缺失或已被修改。${SECURITY_HINT_ZH}`],
  ["Le patch sprint ROTK n’a pas pu être installé. Ferme H1Z1 puis réessaie.", "无法安装 ROTK 冲刺补丁。请关闭 H1Z1 后重试。"],
  ["Le patch sprint ROTK n’a pas pu être supprimé. Ferme H1Z1 puis réessaie.", "无法移除 ROTK 冲刺补丁。请关闭 H1Z1 后重试。"],
  ["Le marqueur du patch sprint ROTK n’a pas pu être écrit. Ferme H1Z1 puis réessaie.", "无法写入 ROTK 冲刺补丁标记。请关闭 H1Z1 后重试。"],
  ["Un dinput8.dll inconnu est présent dans le client ROTK. Supprime-le ou réimporte un client propre.", "ROTK 客户端中存在未知的 dinput8.dll。请删除它，或重新导入干净的客户端。"],
  ["Le proxy vocal ROTK embarqué est absent ou modifié. Ton antivirus l’a peut-être mis en quarantaine : restaure-le depuis Sécurité Windows ou réinstalle le launcher.", `内置的 ROTK 语音代理缺失或已被修改。${SECURITY_HINT_ZH}`],
  ["Le runtime Vivox 5 embarqué est absent ou modifié. Ton antivirus l’a peut-être mis en quarantaine : restaure-le depuis Sécurité Windows ou réinstalle le launcher.", `内置的 Vivox 5 运行库缺失或已被修改。${SECURITY_HINT_ZH}`],
  ["Le SDK Vivox historique est introuvable.", "找不到旧版 Vivox SDK。"],
  ["La version Vivox 5 attendue est absente du client H1Z1.", "H1Z1 客户端中缺少所需的 Vivox 5 版本。"],
  ["Le SDK Vivox actif est inconnu; vérifie les fichiers H1Z1.", "当前使用的 Vivox SDK 未知。请验证 H1Z1 文件。"],
  ["La sauvegarde du SDK Vivox historique est invalide.", "旧版 Vivox SDK 的备份无效。"],
  ["Le proxy vocal ROTK n'a pas été copié correctement.", "ROTK 语音代理未能正确复制。"],
  ["Le patch crouch ROTK obligatoire n'a pas été activé correctement.", "必需的 ROTK 蹲下补丁未能正确启用。"],
  ["Le shim Steam ROTK embarqué est absent ou modifié. Ton antivirus l’a peut-être mis en quarantaine : restaure-le depuis Sécurité Windows ou réinstalle le launcher.", `内置的 ROTK Steam shim 缺失或已被修改。${SECURITY_HINT_ZH}`],
  ["Le shim Steam ROTK n'a pas été copié correctement.", "ROTK Steam shim 未能正确复制。"],
  ["Trop de redirections pendant le téléchargement des assets.", "下载资源时重定向次数过多。"],
  ["Téléchargement d’assets refusé (redirection invalide).", "资源下载被拒绝（重定向无效）。"],
];
for (const [french, chinese] of CHINESE_ERRORS_EXTRA) CHINESE_ERRORS.set(french, chinese);

DYNAMIC_CHINESE_ERRORS.push(
  [/^Un fichier du launcher est absent : (.+)\. Ton antivirus l’a peut-être mis en quarantaine : restaure-le depuis Sécurité Windows ou réinstalle le launcher\.$/, (match) => `缺少启动器文件：${match[1]}。${SECURITY_HINT_ZH}`],
  [/^ROTK ne peut pas jouer depuis un dossier « (.+) »\. Choisis un emplacement indépendant de Steam\.$/, (match) => `ROTK 无法在“${match[1]}”文件夹中运行。请选择 Steam 之外的位置。`],
  [/^Cet emplacement renvoie physiquement vers « (.+) » et ne peut pas être utilisé\.$/, (match) => `此位置实际指向“${match[1]}”，无法使用。`],
  [/^Le client source contient une jonction non sûre : (.+)$/, (match) => `源客户端包含不安全的目录联接：${match[1]}`],
  [/^Type de fichier source non pris en charge : (.+)$/, (match) => `不支持的源文件类型：${match[1]}`],
  [/^Espace disque insuffisant pour les assets : (.+) Go sont nécessaires\.$/, (match) => `资源所需的磁盘空间不足，需要 ${match[1]} GB。`],
  [/^La taille copiée de (.+) ne correspond pas à la source\.$/, (match) => `${match[1]} 的复制大小与源文件不一致。`],
  [/^La copie de (.+) ne correspond pas à la source\.$/, (match) => `${match[1]} 的副本与源文件不一致。`],
  [/^Le fichier source (.+) a changé pendant la copie\.$/, (match) => `复制期间源文件 ${match[1]} 发生了变化。`],
  [/^Erreur launcher ([a-f0-9]+) : (.+)$/, (match) => `启动器错误 ${match[1]}：${match[2]}`],
  [/^Manifeste d’assets invalide : (.+)\.$/, (match) => `资源清单无效：${match[1]}。`],
  [/^Manifeste du jeu de base invalide : (.+)\.$/, (match) => `基础游戏清单无效：${match[1]}。`],
  [/^Archive d’assets invalide : (.+)\.$/, (match) => `资源压缩包无效：${match[1]}。`],
  [/^L’asset (.+) est corrompu \(empreinte SHA-256 inattendue\)\.$/, (match) => `资源 ${match[1]} 已损坏（SHA-256 校验值不符）。`],
  [/^L’asset (.+) dépasse la taille annoncée\.$/, (match) => `资源 ${match[1]} 超出了声明的大小。`],
  [/^Le téléchargement de l’asset (.+) s’est interrompu\.$/, (match) => `资源 ${match[1]} 的下载已中断。`],
  [/^Hôte de téléchargement d’assets non autorisé : (.+)\.$/, (match) => `不允许的资源下载主机：${match[1]}。`],
  [/^Erreur système \(([^)]+)\)\.$/, (match) => `系统错误（${match[1]}）。`],
  [/^Erreur système \(([^)]+)\) : (.+)\.$/, (match) => `系统错误（${match[1]}）：${match[2]}。`],
  [/^Un fichier du launcher a disparu : (.+)\. Ton antivirus l’a probablement mis en quarantaine : restaure-le depuis Sécurité Windows ou réinstalle le launcher\.$/, (match) => `启动器文件 ${match[1]} 已丢失。杀毒软件很可能已将其隔离：请在 Windows 安全中心中恢复，或重新安装启动器。`],
  [/^Accès refusé au fichier (.+) \(([^)]+)\) : droits insuffisants, antivirus ou fichier utilisé par un autre programme\. Réessaie, vérifie les droits du dossier ou ajoute le dossier ROTK aux exclusions de l’antivirus\.$/, (match) => `无法访问文件 ${match[1]}（${match[2]}）：权限不足、被杀毒软件拦截，或文件正被其他程序占用。请重试，检查文件夹权限，或将 ROTK 文件夹添加到杀毒软件的排除项中。`],
  [/^Disque plein pendant l’écriture de (.+)\. Libère de l’espace puis réessaie\.$/, (match) => `写入 ${match[1]} 时磁盘已满。请释放空间后重试。`],
  [/^Fichier introuvable : (.+)\.$/, (match) => `找不到文件：${match[1]}。`],
  [/^Windows n’a pas pu initialiser H1Z1 : (.+)$/, (match) => `Windows 无法启动 H1Z1：${match[1]}`],
);

DYNAMIC_ENGLISH_ERRORS.push(
  [/^Windows n’a pas pu initialiser H1Z1 : (.+)$/, (match) => `Windows could not start H1Z1: ${match[1]}`],
  [/^Manifeste du jeu de base invalide : (.+)\.$/, (match) => `Invalid base game manifest: ${match[1]}.`],
  // The reason inside the attestation sentence can itself be a French message.
  [/^(ROTK could not verify your game files: )(.+?)( Check your connection and try again\.)$/, (match) => `${match[1]}${localizeServiceError(match[2], "en")}${match[3]}`],
);

const ACCOUNT_CONNECTION_ERRORS = {
  network: {
    en: "Unable to connect to the ROTK account service. Please try again.",
    fr: "Impossible de joindre le service de compte ROTK. Réessaie.",
    zh: "无法连接 ROTK 账号服务，请重试。",
  },
  timeout: {
    en: "The ROTK account service did not respond in time. Please try again.",
    fr: "Le service de compte ROTK n’a pas répondu à temps. Réessaie.",
    zh: "ROTK 账号服务响应超时，请重试。",
  },
  dns: {
    en: "Unable to resolve the ROTK account server address. Please try again later.",
    fr: "Impossible de résoudre l’adresse du serveur de compte ROTK. Réessaie plus tard.",
    zh: "无法解析 ROTK 账号服务器地址，请稍后重试。",
  },
  interrupted: {
    en: "The connection to the ROTK account service was interrupted. Please try again.",
    fr: "La connexion au service de compte ROTK a été interrompue. Réessaie.",
    zh: "与 ROTK 账号服务的连接已中断，请重试。",
  },
  certificate: {
    en: "Unable to verify the ROTK account service certificate. Check your computer’s date and time.",
    fr: "Impossible de vérifier le certificat du service de compte ROTK. Vérifie la date et l’heure de ton ordinateur.",
    zh: "无法验证 ROTK 账号服务的证书，请检查电脑的日期和时间。",
  },
  interception: {
    en: "Unable to verify the ROTK account service certificate. Your antivirus or a proxy may be inspecting secure connections: turn off HTTPS scanning for the launcher or check your proxy settings.",
    fr: "Impossible de vérifier le certificat du service de compte ROTK. Ton antivirus ou un proxy inspecte peut-être les connexions sécurisées : désactive l’analyse HTTPS pour le launcher ou vérifie tes paramètres de proxy.",
    zh: "无法验证 ROTK 账号服务的证书。杀毒软件或代理可能正在检查加密连接，请为启动器关闭 HTTPS 扫描，或检查代理设置。",
  },
  response: {
    en: "The ROTK account service returned an invalid response. Please try again later.",
    fr: "Le service de compte ROTK a renvoyé une réponse invalide. Réessaie plus tard.",
    zh: "ROTK 账号服务返回异常，请稍后重试。",
  },
} satisfies Record<string, Record<AppLocale, string>>;

/** A message one of the tables knows as a whole, or null. Never looks inside it. */
function translateKnown(message: string, locale: "en" | "zh"): string | null {
  const tables: Array<[Map<string, string>, Array<[RegExp, (match: RegExpMatchArray) => string]>]> = locale === "zh"
    ? [[CHINESE_ERRORS, DYNAMIC_CHINESE_ERRORS], [ENGLISH_ERRORS, DYNAMIC_ENGLISH_ERRORS]]
    : [[ENGLISH_ERRORS, DYNAMIC_ENGLISH_ERRORS]];
  for (const [exact, dynamic] of tables) {
    const found = exact.get(message);
    if (found) return found;
    for (const [pattern, translate] of dynamic) {
      const match = message.match(pattern);
      if (match) return translate(match);
    }
  }
  return null;
}

/**
 * "<English text> <French system text>", for example "terminated Erreur système (ECONNRESET, read).":
 * translate the first tail a table knows and keep the head. Only whole-table lookups, no
 * recursion: an unknown message costs one lookup per word, not one per split of it.
 */
function localizeWrappedError(message: string, locale: "en" | "zh"): string | null {
  for (let space = message.indexOf(" "); space !== -1; space = message.indexOf(" ", space + 1)) {
    const localized = translateKnown(message.slice(space + 1), locale);
    if (localized !== null) {
      const head = message.slice(0, space);
      return `${translateKnown(head, locale) ?? head} ${localized}`;
    }
  }
  return null;
}

export function localizeServiceError(message: string, locale: AppLocale): string {
  const accountError = message.match(/^(Unable to reach|Invalid response from) the ROTK account service(?: \((timeout|[A-Z][A-Z0-9_]{0,63}|HTTP [1-5]\d{2})\))?$/);
  if (accountError) {
    const code = accountError[2];
    let kind: keyof typeof ACCOUNT_CONNECTION_ERRORS = "network";
    if (accountError[1] === "Invalid response from") kind = "response";
    else if (["timeout", "ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT"].includes(code)) kind = "timeout";
    else if (["ENOTFOUND", "EAI_AGAIN"].includes(code)) kind = "dns";
    else if (["ECONNRESET", "EPIPE", "UND_ERR_SOCKET"].includes(code)) kind = "interrupted";
    else if (["CERT_HAS_EXPIRED", "CERT_NOT_YET_VALID"].includes(code)) kind = "certificate";
    // Node trusts only its bundled roots, so an antivirus or proxy that
    // re-signs HTTPS fails here; the clock only affects the dates above.
    else if (["DEPTH_ZERO_SELF_SIGNED_CERT", "SELF_SIGNED_CERT_IN_CHAIN", "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "ERR_TLS_CERT_ALTNAME_INVALID"].includes(code)) kind = "interception";
    return ACCOUNT_CONNECTION_ERRORS[kind][locale] + (code ? ` (${code})` : "");
  }
  if (locale === "fr") {
    const exact = FRENCH_ERRORS.get(message);
    if (exact) return exact;
    for (const [pattern, translate] of DYNAMIC_FRENCH_ERRORS) {
      const match = message.match(pattern);
      if (match) return translate(match);
    }
    return message;
  }
  if (locale === "zh") {
    const exact = CHINESE_ERRORS.get(message);
    if (exact) return exact;
    for (const [pattern, translate] of DYNAMIC_CHINESE_ERRORS) {
      const match = message.match(pattern);
      if (match) return translate(match);
    }
    const wrapped = localizeWrappedError(message, "zh");
    if (wrapped) return wrapped;
    // Everything else: English reads better than French for most players.
    return localizeServiceError(message, "en");
  }
  const exact = ENGLISH_ERRORS.get(message);
  if (exact) return exact;
  for (const [pattern, translate] of DYNAMIC_ENGLISH_ERRORS) {
    const match = message.match(pattern);
    if (match) return translate(match);
  }
  // "<known message> <system cause>", built by rawErrorMessage for wrapped errors.
  for (const [french, english] of ENGLISH_ERRORS) {
    if (message.startsWith(`${french} `)) {
      return `${english} ${localizeServiceError(message.slice(french.length + 1), locale)}`;
    }
  }
  return localizeWrappedError(message, "en") ?? message;
}
