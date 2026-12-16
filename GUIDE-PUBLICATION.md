# DevSpace Africa V8 — publication statique automatique

## Architecture et données

Le site public reste HTML/CSS/JS, distribué par Netlify. La « base de données » est constituée des fichiers `public/events.json` et `public/config.json` versionnés sur GitHub. Ce n'est pas un moteur SQL : seuls les contenus publics sont partagés. Le coffre AES-GCM existant conserve les brouillons, les sauvegardes et la copie locale des abonnés. Ne jamais copier le coffre, les CSV ou les secrets dans le dépôt. Netlify Forms et Buttondown restent inchangés.

L'API de publication est une fonction Netlify (`netlify/functions/publication.mjs`), et non un serveur permanent. Elle vérifie une session GitHub autorisée, valide les champs et écrit les deux fichiers dans un seul commit Git non forcé. Elle ne permet pas de modifier arbitrairement d'autres chemins. Une révision SHA-256 vérifiée côté serveur interdit l'écrasement d'une modification intervenue après la comparaison. Le dépôt conserve l'historique et permet un retour arrière.

## 1. Préparer GitHub

1. Faites une sauvegarde du coffre actuel depuis `/admin/` et conservez-la hors du dépôt. Sauvegardez également le dépôt existant.
2. Créez ou utilisez un dépôt GitHub **privé** de préférence, contenant le projet entier (et pas seulement `public/`). La branche de production (exemple `main`) doit être liée à Netlify. Importez la V8 dans le dépôt existant en conservant les données publiques plus récentes si nécessaire. Vérifiez les différences avant le premier commit.
3. Dans GitHub, activez la double authentification sur chaque compte administrateur. Récupérez les identifiants numériques des administrateurs : visitez `https://api.github.com/users/VOTRE_NOM_GITHUB` et relevez le champ `id` (et non le login). N'ajoutez que les comptes autorisés.
4. Dans GitHub > Settings > Developer settings > OAuth Apps > New OAuth App, créez l'application :
   - Application name : DevSpace Africa Publication
   - Homepage URL : `https://devspaceafrica.org`
   - Authorization callback URL : `https://devspaceafrica.org/.netlify/functions/publication?action=callback`
   - Device Flow : désactivé.
   Copiez le Client ID et générez le Client Secret. Le flux OAuth utilise PKCE, `state` et le scope `read:user` pour vérifier l'identifiant et l'activation du MFA. Il ne demande pas le scope `repo`.
5. Créez un **fine-grained personal access token** (GitHub > Settings > Developer settings > Personal access tokens > Fine-grained tokens). Sélectionnez exclusivement le dépôt du site, avec `Contents: Read and write` (Metadata est implicite). Limitez la durée de vie, planifiez sa rotation et ne partagez jamais le token. Si le dépôt appartient à une organisation, l'approbation du token peut être nécessaire. Idéalement, utilisez un compte technique dédié, avec seulement les accès nécessaires. Le token doit pouvoir écrire sur la branche de production ; ne désactivez pas globalement la protection des branches. Si une règle impose un PR ou des commits signés, cette publication directe sera refusée : utilisez alors un workflow d'approbation adapté, non fourni ici.

## 2. Configurer Netlify

Connectez le dépôt à Netlify, branche de production identique à celle choisie. Activez les builds automatiques et vérifiez `netlify.toml` (publish = `public`, commande Python existante, functions = `netlify/functions`). Le dossier `server/` n'est pas publié. Conservez le domaine HTTPS officiel et choisissez une seule origine canonique ; les autres domaines doivent rediriger vers celui-ci. Le domaine d'exemple ci-dessous doit correspondre exactement à l'origine réelle.

Dans Project configuration > Environment variables, créez ces variables **sur Netlify uniquement**, contexte Production et scope Functions si disponible. Ne les mettez pas dans `netlify.toml`, GitHub, les fichiers JSON ou le JavaScript public. N'autorisez pas les previews à disposer des secrets de production.

| Variable | Valeur |
| --- | --- |
| `PUBLICATION_ORIGIN` | `https://devspaceafrica.org` (sans slash final) |
| `GITHUB_OAUTH_CLIENT_ID` | Client ID de l'application OAuth |
| `GITHUB_OAUTH_CLIENT_SECRET` | Client Secret de l'application OAuth |
| `GITHUB_ADMIN_IDS` | Identifiants numériques autorisés, séparés par des virgules |
| `GITHUB_PUBLISH_REPO` | `PROPRIETAIRE/DEPOT` (nom exact) |
| `GITHUB_PUBLISH_BRANCH` | `main` (ou branche de production réelle) |
| `GITHUB_PUBLISH_TOKEN` | Token finement restreint créé à l'étape 1 |
| `PUBLICATION_SESSION_SECRET` | Secret aléatoire d'au moins 32 octets, encodé en base64url |

Générez le dernier secret en local, par exemple avec Node :

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Lancez le premier déploiement de la V8. Assurez-vous que Netlify Forms reste activé si vous utilisez les formulaires existants. Le build automatique et les Functions sont soumis aux limites et conditions de votre offre Netlify ; vérifiez votre quota. Un hébergement statique simple (sans fonction Netlify), Vercel ou un dépôt manuel du seul dossier public ne peut pas assurer ce nouveau flux.

## 3. Publier

1. Ouvrez `https://devspaceafrica.org/admin/` depuis le même navigateur et la même origine que précédemment. Déverrouillez le coffre avec l'ancien mot de passe. Si le navigateur a changé, restaurez la sauvegarde chiffrée.
2. Enregistrez un événement, résumé, configuration ou chiffre clé. Il reste un brouillon.
3. Cliquez sur **Publier sur le site**, puis **Connexion GitHub sécurisée**. Après le retour GitHub, déverrouillez à nouveau le coffre. Seuls les IDs autorisés dont le MFA GitHub est activé peuvent obtenir une session de publication.
4. Cliquez sur **Comparer avant publication**. Vérifiez le résumé des changements et les deux versions JSON ; en particulier, les éventuelles suppressions ou anciennes données du coffre. Si vous préférez repartir du dépôt, sauvegardez le coffre puis cliquez sur **Reprendre les données du dépôt** (remplace les brouillons publics, conserve les abonnés). Recréez les modifications voulues.
5. Cochez la confirmation, puis **Confirmer et déployer automatiquement**. Les deux fichiers sont enregistrés dans un commit unique. Netlify doit recevoir le push et lancer la construction. Un commit accepté ne garantit pas que le déploiement est terminé.
6. Cliquez sur **Vérifier la mise en ligne** pour comparer les données réellement servies par le site avec celles du dépôt. Si elles diffèrent, consultez Deploys dans Netlify. Ne créez pas plusieurs commits inutiles. Si GitHub contient déjà la même version, aucun nouveau commit n'est créé.

Les exports manuels restent disponibles comme secours. Un ancien coffre n'est pas automatiquement écrasé lors de l'installation. La publication en cours dans un autre navigateur n'est pas visible dans votre coffre jusqu'à une reprise du dépôt. Le serveur protège la fenêtre entre comparaison et commit ; il ne fusionne pas automatiquement les anciens brouillons. Une confirmation explicite peut remplacer une donnée ancienne par un brouillon, d'où la comparaison obligatoire.

## 4. Sécurité et limites

- Le fichier HTML de l'administration est public, mais la lecture du dépôt par l'API et toutes les écritures sont interdites sans session serveur. Le mot de passe du coffre seul n'autorise jamais une publication.
- GitHub OAuth avec PKCE, cookie `Secure`, `HttpOnly`, `SameSite`, état OAuth limité à 10 min, cookie de session signé HMAC limité à 15 min, origine POST vérifiée, contrôle des IDs à chaque requête. Le MFA GitHub doit être activé lors de l'authentification ; ce n'est pas une nouvelle demande de facteur à chaque publication. Le coffre reste verrouillé après 5 min d'inactivité. Le verrouillage tente aussi de supprimer la session serveur.
- La session est stateless : la déconnexion supprime le cookie du navigateur, pas une copie dérobée précédemment. Pour révoquer immédiatement un administrateur, retirez son ID de la configuration de production et redéployez ; pour invalider les anciennes sessions, faites également tourner le secret. Protégez les comptes Netlify/GitHub par MFA, limitez les droits d'accès et surveillez les commits.
- Validation stricte des champs autorisés, dates, liens et tailles (requête ≤ 500 000 octets, 1 000 événements max), rejet des propriétés privées, contrôle des révisions, interdiction de force-push. Les contenus publics, y compris l'historique Git, ne doivent contenir aucune donnée confidentielle, même dans un champ de texte libre.
- Les fonctions n'écrivent pas sur le disque Netlify. Les données sont persistantes dans GitHub. Les brouillons et abonnés ne constituent pas une base de données centralisée et ne sont pas synchronisés entre appareils. Si vous souhaitez une vraie base relationnelle privée pour les comptes, abonnés et brouillons, une architecture supplémentaire (ex. PostgreSQL) sera nécessaire.
- Le token de publication donne techniquement accès aux contenus du dépôt sélectionné : ne le divulguez pas. Aucun système ne garantit une sécurité absolue ; prévoir la surveillance des logs, les quotas/rate limits Netlify et des tests de sécurité indépendants avant une utilisation critique.

## 5. Tests et dépannage

```sh
node --test tests/*.test.mjs
python -m unittest discover -s tests -p 'test_*.py'
```

`python -m http.server 8000 --directory public` permet de vérifier le coffre local et le site mais pas l'API de publication. Les tests Node simulent les appels GitHub : aucun token ou compte réel n'est nécessaire. Pour le test réel, effectuez la configuration ci-dessus, puis vérifiez sur le domaine canonique : refus d'un compte non autorisé, refus du MFA désactivé, connexion valide, publication d'un événement de test, commit, build Netlify, visibilité sur un autre appareil, puis suppression de l'événement test. Vérifiez aussi que le coffre existant n'a pas été perdu et qu'aucune donnée privée n'apparaît dans les commits.

Le déploiement et l'authentification réels ne sont pas vérifiés dans la livraison, faute de comptes et de secrets. Si le statut indique « non configurée », contrôlez les huit variables et redéployez. Si GitHub renvoie 403 ou 422, vérifiez les droits, la branche et ses règles, puis comparez à nouveau. En cas de timeout, vérifiez le dépôt avant de réessayer : un commit a pu être accepté.

Documentation officielle :
- https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps
- https://docs.github.com/en/rest/users/users
- https://docs.github.com/en/rest/git/refs
- https://docs.netlify.com/deploy/create-deploys/
- https://docs.netlify.com/build/functions/environment-variables/

Résultat de livraison : 22 tests Node et 13 tests Python réussis. La tentative de test Chromium de bout en bout a été bloquée par la politique de navigation de l'environnement (`ERR_BLOCKED_BY_ADMINISTRATOR`) ; le parcours visuel et le déploiement réel restent à valider.
