# Orbit 0.11.0 — Un dashboard mieux organisé

- Spotify rejoint la colonne de gauche, au-dessus de l’agenda et des mails. Les tâches sont placées sous les notes dans la colonne de droite.
- Suppression de la phrase sous l’heure.
- Préférences réorganisées en quatre rubriques : Général, Bibliothèque, Spotify et Google. Les configurations avancées et le dépannage sont repliés ; navigation possible au clavier et disposition adaptée aux petites fenêtres.
- Les agendas Google de numéros de semaine sont exclus de la synchronisation et de l’affichage.
- Lecture/pause, précédent/suivant, position et volume utilisent directement le SDK du lecteur intégré. L’API reste utilisée pour charger un contexte de lecture, l’aléatoire, la répétition et les playlists.
- Correction des fausses erreurs « Réponse Spotify invalide » sur les commandes réussies dont la réponse n’est pas du JSON.
- Les états locaux du SDK priment sur les données distantes en retard. Le curseur reste sur la valeur choisie pendant la commande de volume et les anciens événements ne peuvent plus rétablir un ancien état.

77 tests automatisés et vérifications complémentaires de l’interface en portrait/fenêtre étroite, des quatre rubriques des préférences, des mises à jour et du processus audio natif. Les régressions Spotify sont testées avec des états SDK et des réponses API simulés ; aucun compte personnel n’est utilisé par ces tests.
