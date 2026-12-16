# DevSpace Africa V8 — publication statique automatique

**Nouveau :** consultez [GUIDE-PUBLICATION.md](GUIDE-PUBLICATION.md) pour configurer GitHub OAuth, le MFA et les variables Netlify. La publication automatique remplace les étapes manuelles ci-dessous ; les exports restent des solutions de secours. Les sections historiques V3–V7 décrivent les versions précédentes.

Site communautaire statique : HTML5, CSS, JavaScript natif. Design éditorial inspiré de la capture Uqbar fournie, avec illustration SVG originale et couleurs DevSpace Africa (#07172F, #0075CE, #13E2A1). Typographie système, sans service de polices externe. Les données historiques du dépôt initial sont conservées ; aucun membre, partenaire, événement ou témoignage fictif ajouté.

## Démarrer

Depuis la racine du projet :

```sh
python -m http.server 8000 --directory public
```

Sous Windows : `py -m http.server 8000 --directory public`.
Site : http://localhost:8000/ ; administration : http://localhost:8000/admin/.
Le protocole HTTPS est obligatoire hors localhost pour Web Crypto. Ne pas ouvrir directement les fichiers via file://.

## Administration statique et sécurité

Au premier accès, créez votre propre mot de passe (14 caractères minimum ; privilégier une phrase de passe longue et unique). Aucun mot de passe par défaut, aucune clé privée ni mot de passe en clair dans les sources ou le stockage. Le coffre initialise ses données depuis events.json et config.json.

- Gestion de plusieurs événements à venir, des archives et des résumés en texte simple ; création, modification et suppression. Les événements dont la date est passée restent à confirmer dans l’admin jusqu’à rédaction du résumé.
- Chiffres clés calculés (événements et archives) et chiffres vérifiés saisis manuellement (membres, pays, participants, partenaires).
- Newsletter : configuration Buttondown et import facultatif d’une copie CSV chiffrée des abonnés, recherche, effacement local.
- Configuration des coordonnées et services publics.
- Enregistrement chiffré local : AES-256-GCM, dérivation PBKDF2-HMAC-SHA256 (600 000 itérations), sel aléatoire de 128 bits par clé, IV aléatoire de 96 bits par écriture. Le mot de passe n'est pas conservé ; le déchiffrement authentifié valide le mot de passe. La clé non exportable reste en mémoire pendant la session.
- Verrouillage manuel ou après cinq minutes d'inactivité ; changement de mot de passe ; sauvegarde et restauration chiffrées. Sauvegardez le coffre après chaque modification importante ; effacer les données du navigateur peut le supprimer. Les anciens fichiers de sauvegarde gardent leur ancien mot de passe.

**Limite fondamentale :** /admin/ est un fichier public, pas une route authentifiée côté serveur. Un autre visiteur peut créer son propre coffre local mais ne peut ni déchiffrer le vôtre sans son mot de passe, ni publier sur votre dépôt sans autorisation GitHub/Netlify. Le chiffrement protège les données au repos ; il ne protège pas contre un navigateur compromis, une extension malveillante, une modification malveillante du code servi ou un mot de passe faible. Il n'y a pas de récupération du mot de passe du coffre ni de synchronisation des brouillons ou de protection serveur contre les tentatives hors ligne. En V8, les écritures du dépôt sont contrôlées côté serveur par GitHub OAuth et une liste d'administrateurs avec MFA. La copie facultative des adresses e-mail contient des données personnelles : réservez-la à un appareil de confiance, limitez sa conservation, supprimez les exports CSV en clair après import et ne stockez pas de secrets serveur. Le HTTPS protège les échanges en transit ; les données du site public doivent rester lisibles par tous.

## Publication manuelle de secours

1. Ouvrez l'onglet Publication et sécurité.
2. Téléchargez une sauvegarde chiffrée et gardez-la hors du dépôt et de public/.
3. Exportez events.json et config.json, remplacez les deux fichiers dans public/ du dépôt GitHub.
4. Commit et push ; Netlify redéploie le site. Les anciens résumés HTML restent dans public/live/ ; les nouveaux résumés texte sont affichés dans les cartes d'archives.

Ne publiez jamais le fichier de sauvegarde. Utilisez un seul opérateur à la fois pour éviter d'écraser les changements d'un autre coffre. L'outil CLI tools/manage.py hérité reste disponible pour les anciennes archives HTML ; ne mélangez pas les workflows sans réinitialiser ou actualiser les brouillons du coffre.

## Déploiement Netlify Free (recommandé)

1. Créez un dépôt GitHub et poussez le contenu de ce dossier à la racine (public/, netlify.toml, README.md, etc.). Ne poussez jamais le coffre ni les exports CSV d'abonnés.
2. Connectez-vous à https://app.netlify.com/ ; Add new project → Import an existing project → GitHub.
3. Choisissez le dépôt, branche main, base directory vide, build command `python3 tools/sync_youtube.py`, publish directory `public`. Le fichier `netlify.toml` configure déjà le dossier public. Aucun secret obligatoire ni compilation du site.
4. Déployez, puis ouvrez Forms dans le tableau de bord Netlify et activez la détection de formulaires si elle ne l'est pas déjà. Redéployez si nécessaire. Vérifiez que les quatre formulaires `contact`, `partenaire`, `speaker` et `newsletter` apparaissent.
5. Testez chacun avec une demande fictive, contrôlez sa présence dans le tableau de bord (y compris la boîte spam), configurez les notifications e-mail, puis supprimez les données de test.
6. Configurez les liens sociaux et Buttondown dans /admin/, exportez les JSON et poussez les modifications.

Les formulaires statiques natifs utilisent le honeypot `botcheck` et le POST URL-encodé. Le JavaScript détecte le champ `form-name` ajouté par Netlify lors du traitement HTML ; si absent, il conserve le repli Web3Forms (clé publique facultative). Le serveur Python local ne collecte pas les formulaires. La newsletter utilise Buttondown si configuré ; sinon Netlify Forms collecte les demandes, sans envoi automatique. Le tableau Netlify permet de consulter les messages ; ces derniers ne sont pas automatiquement synchronisés avec le coffre local.

Le fichier `public/_headers` applique les en-têtes de sécurité, le non-cache des JSON et le noindex/no-store de l'administration, y compris pour un dépôt manuel du dossier public. Désactivez les injections de scripts optionnelles (Netlify Drawer, etc.) si elles entrent en conflit avec la CSP. `vercel.json` est conservé pour compatibilité ; Netlify ne l'utilise pas.

Pour tester rapidement via dépôt manuel, téléversez uniquement le dossier `public/` sur https://app.netlify.com/drop ; pour les mises à jour régulières, privilégiez GitHub. Vérifiez le traitement des formulaires après activation et redéploiement. Les quotas Free et conditions du service restent applicables.

**Migration depuis Vercel ou localhost :** sauvegardez votre coffre chiffré puis importez-le depuis la nouvelle adresse Netlify. Le stockage local dépend de l'origine (domaine) ; il n'est pas partagé automatiquement. Ne publiez jamais la sauvegarde.

Documentation : https://docs.netlify.com/manage/forms/setup/ et https://docs.netlify.com/manage/routing/headers/.

## Avant mise en production

Vérifier les liens WhatsApp et réseaux sociaux déjà configurés, renseigner le mail officiel, Netlify Forms et les notifications. La clé Web3Forms est facultative pour le repli hors Netlify. Vérifier la délivrabilité et l’anti-spam. Confirmer le domaine devspaceafrica.org repris de l'original et adapter sitemap.xml, robots.txt, métadonnées et notice de confidentialité. Ne publier aucune donnée personnelle non autorisée. Vérifier la conformité de la notice avant d'activer les formulaires.

## Tests

```sh
python -m unittest discover -s tests -v
node --test tests/*.test.mjs
node --input-type=module --check < public/app.js
node --input-type=module --check < public/admin/admin.js
node --check public/admin/vault.js
```

7 tests Python et 9 tests Node réussis. Tests cryptographiques : mauvais mot de passe, intégrité, non-présence du texte en clair, IV renouvelé, rotation de clé, format du coffre. Rendu Chromium avec HTML/CSS/JS intégrés et réponses JSON simulées : recherche, onglets, FAQ, navigation mobile et absence de débordement à 390 px. Les tests navigateur hérités de la V3 concernaient le rendu simulé ; parcours d'administration de bout en bout, téléchargement/restauration en navigateur, CSP réelle, services externes, Lighthouse et audit WCAG complet restent à vérifier sur localhost ou Netlify. Aucun score 10/10 certifié.

## Activer la newsletter

1. Créer un compte sur https://buttondown.com/ et vérifier son adresse expéditrice. Configurer la confirmation d’inscription et le lien de désinscription, puis vérifier les conditions et la confidentialité.
2. Dans `/admin/`, ouvrir Newsletter et saisir le nom d’utilisateur public Buttondown (pas la clé API). Enregistrer, exporter config.json, remplacer le fichier public et redéployer.
3. Tester une inscription avec une adresse de test, vérifier la confirmation côté Buttondown, puis la désinscription. Le formulaire HTML transmet directement au service ; il ne prétend jamais qu’un abonnement a réussi avant la réponse du prestataire.
4. Pour les campagnes et les abonnements actifs, utiliser le tableau de bord Buttondown. Pour une copie locale, exporter un CSV contenant une colonne `email` et éventuellement `type` ou `status`, puis l’importer dans l’admin. Un import remplace la copie précédente, sans modifier le service. Les doublons d’adresse sont regroupés (dernière ligne conservée). Le total affiché est le nombre d’adresses de la copie, pas nécessairement le nombre d’abonnés actifs.
5. Ne jamais committer un CSV ou un coffre. Les fichiers publics ne contiennent que les événements, chiffres agrégés et configuration publique.

Documentation officielle : https://docs.buttondown.com/building-your-subscriber-base ; tarifs : https://buttondown.com/pricing (100 premiers abonnés gratuits à la date de vérification, 7 décembre 2026).

## Migration V3 → V4

Le coffre utilise le même identifiant de stockage et le même format chiffré. Sur la même origine, l’ancien coffre s’ouvre avec son mot de passe. Sur une nouvelle origine, importez votre sauvegarde chiffrée V3. Le champ `prochain` est converti en tableau `avenir`. Les modifications restent locales jusqu’aux exports et au redéploiement.


## V5 — Réseaux sociaux, replays et typographie

- Les quatre réseaux officiels sont visibles sous le titre d’accueil, dans le menu « Nous suivre », dans une section dédiée et dans le pied de page. Dans `/admin/`, onglet Configuration, renseignez les URL HTTPS officielles de WhatsApp (groupe ou chaîne), Facebook, LinkedIn et YouTube. Les liens non configurés renvoient à la section sociale ou à la demande de contact. Aucun lien fictif n’est livré.
- Dans Résumés des webinaires, créez ou modifiez une archive et ajoutez le lien du replay YouTube (facultatif) : `youtube.com/watch?v=…`, `youtu.be/…`, `youtube.com/live/…` ou `youtube.com/shorts/…`. Le lien vidéo est normalisé et exporté avec `events.json`. Les liens sont visibles sur la carte du résumé, dans la bibliothèque de replays et sur la page historique Ouessè.com lorsqu’elle est renseignée. Les nouveaux résumés restent en texte simple. Le lecteur en mode de confidentialité amélioré ne se charge qu’après action du visiteur ; le lien direct reste disponible si la vidéo ne permet pas l’intégration. La CSP autorise uniquement les cadres youtube-nocookie.com. Le service peut recevoir des données techniques lorsque l’utilisateur lance le lecteur.
- Enregistrez, puis exportez config.json et events.json depuis Publication et sécurité. Remplacez les fichiers correspondants dans public/ sur GitHub pour publier. Les anciens coffres V3/V4 restent compatibles ; les nouveaux champs sont facultatifs.
- Typographie locale : Segoe UI/Aptos et polices système de remplacement pour les paragraphes, Avenir Next/Segoe UI et alternatives système pour les titres secondaires. Le grand titre d’accueil garde la famille, la graisse, les couleurs et les dimensions V4. Aucun fichier de police n’est distribué et aucun service de polices distant n’est sollicité ; l’apparence exacte dépend des polices disponibles sur l’appareil.
- Validation V5 : 7 tests Python + 13 tests Node réussis (20 au total), dont validation des domaines, formats de vidéo, liens invalides et export sans données privées. Chromium a vérifié le site public en HTML/CSS/JS intégrés avec JSON simulé : affichage des réseaux, liens, présence du replay, création du lecteur après clic, recherche, newsletter, navigation mobile et absence de débordement à 390 px. La navigation HTTP/HTTPS est bloquée dans cet environnement ; le parcours complet de l’administration, la lecture réelle des vidéos, les liens officiels et le déploiement restent à tester. L’aperçu replay utilise un identifiant fictif uniquement pour la démonstration ; celui-ci n’est pas inclus dans les données publiques.

## V6 — Animation du titre d’accueil

Seul `#headline` bénéficie d’un effet machine à écrire au chargement (32 ms par caractère, une seule lecture). Le titre original reste dans le DOM, avec sa typographie, sa couleur et sa mise en page. Le curseur disparaît en fin d’animation. Le titre complet est affiché sans animation si le visiteur préfère réduire les mouvements, si JavaScript est désactivé ou si le navigateur ne prend pas en charge CSS Custom Highlight. Aucun changement du coffre, des données, de la newsletter ou de la configuration Vercel.

## Validation de cette adaptation

Les tests locaux ne prouvent pas la réception des formulaires chez Netlify. La première publication, la réception des demandes, les en-têtes HTTP réels et la newsletter doivent être contrôlés sur le compte du propriétaire. Le domaine officiel confirmé est devspaceafrica.org.

## Liens sociaux fournis par le propriétaire — 7 décembre 2026

Les quatre liens transmis sont préconfigurés dans `public/config.json` (WhatsApp, Facebook, LinkedIn, YouTube). Les boutons Facebook et LinkedIn ouvrent désormais directement le profil Facebook et la page LinkedIn officielle fournis par le propriétaire. Le lien WhatsApp a également été actualisé. Le lien YouTube ouvre la chaîne ; les URL individuelles des replays restent à renseigner. Les URL sont validées localement, sans vérification de leur accessibilité externe.

Si vous utilisez un coffre admin existant, reportez ces quatre liens dans Configuration avant de réexporter config.json, pour éviter de rétablir l’ancienne configuration. Les nouveaux coffres lisent automatiquement config.json. La newsletter reste à configurer.

Validation de cette mise à jour : 10 tests Python et 15 tests Node réussis (25 au total). Les quatre URL fournies et les libellés des boutons sont contrôlés ; leur accessibilité externe reste à vérifier.

## Correctif des liens directs

Les 14 boutons de réseaux sociaux et de chaîne vidéo contiennent les URL officielles directement dans `public/index.html`, en plus de `public/config.json`. Ils fonctionnent même si JavaScript ou le chargement JSON échoue. Après une modification future des réseaux, le site hébergé charge les nouvelles URL depuis config.json ; pour maintenir également le repli sans JavaScript à jour, modifiez les href correspondants dans index.html.

Pour un ancien coffre, ouvrez Configuration puis cliquez sur **Reprendre les liens du site publié** après avoir déployé cette version. Cela met à jour uniquement les quatre réseaux dans le coffre. Ne supprimez pas le coffre ni les données existantes.

Pour le test complet du site et de l’administration, utilisez `py -m http.server 8000 --directory public`, puis http://localhost:8000/ ; un double-clic sur index.html ne permet pas de charger les modules et JSON sur tous les navigateurs. Domaine officiel : https://devspaceafrica.org.

## V7 — Replays et vérification générale

- Le lien fourni `https://www.youtube.com/watch?v=ZT-B7s2_dWA` est associé à SuguPrix (association déduite de l’échange, titre et lecture à confirmer sur YouTube). Il figure dans events.json et dans les liens HTML de secours. SuguPrix est archivé au 28 novembre 2026 ; Ouessè.com est conservé. Les chiffres non communiqués ne sont pas inventés.
- Un accès direct à toutes les vidéos de la chaîne reste disponible en permanence. Pour enrichir automatiquement la bibliothèque au prochain déploiement, activez YouTube Data API v3 dans Google Cloud, créez une clé restreinte à cette API et ajoutez `YOUTUBE_API_KEY` comme variable d’environnement de build dans Netlify (jamais dans public/ ni dans Git). Le script tools/sync_youtube.py récupère au plus 50 vidéos publiques récentes via la playlist des uploads ; aucun serveur permanent ni appel API depuis le navigateur. Sans clé ou en cas d’échec, les replays manuels restent disponibles. La synchronisation intervient au déploiement, pas instantanément après publication sur YouTube. Le lien vers la chaîne donne toujours accès à ses vidéos.
- Activez Forms et redéployez : contact, partenaire, speaker et newsletter doivent être détectés. Sans compte Buttondown, les inscriptions sont collectées via Netlify Forms ; ce service n’envoie pas de newsletters et ne gère pas les désinscriptions des campagnes. Avant tout envoi, gérez les consentements et les désinscriptions via un outil dédié.
- Admin existant : Configuration → Importer les nouvelles archives et replays. Cette action ajoute les archives manquantes ou renseigne les liens vidéo vides, sans écraser les brouillons. Si SuguPrix figure encore dans les événements programmés, traitez ou supprimez cette ancienne entrée après vérification. Sauvegardez le coffre avant export.
- Déployez de préférence via GitHub sur Netlify avec le dossier public et la commande de build prévue dans netlify.toml. Un dépôt manuel du dossier public ne lance pas la synchronisation YouTube.
- Les tests locaux ne prouvent ni la disponibilité de la vidéo, ni la réception effective de formulaires, ni le bon fonctionnement d'une clé API réelle.

## Édition code source lisible (sans minification)

Cette archive reprend l’intégralité de la V7 Netlify et remet en forme les fichiers HTML, CSS, JavaScript, Python, JSON, XML et SVG. Aucun processus de minification ni outil de compilation supplémentaire n’est requis. Les chaînes de texte, les données, les URL officielles, le replay fourni, le coffre et les configurations d’hébergement sont conservés. Les groupes de balises inline et certaines chaînes longues restent sur une ligne afin de préserver le contenu et son espacement. Les 13 tests Python et les 15 tests Node ont été réexécutés avec succès. Aucun nouveau test de déploiement ou de rendu en navigateur n’a été effectué pour cette édition.
