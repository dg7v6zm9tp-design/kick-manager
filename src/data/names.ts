// Vor- und Nachnamen nach Ländern. Kombinationen ergeben erfundene Spieler;
// Nachnamen bekannter Profis sind bewusst nicht dabei, echte Kombinationen
// fängt RESERVED_NAMES ab (dann wird neu gezogen).

export interface NamePool {
  first: readonly string[]
  last: readonly string[]
}

/** Deutsche Vornamen (Jahrgänge der Spieler) */
export const FIRST_NAMES = [
  'Lukas', 'Jonas', 'Felix', 'Maximilian', 'Leon', 'Paul', 'Elias', 'Tobias', 'Florian',
  'Sebastian', 'Matthias', 'Stefan', 'Michael', 'Andreas', 'Simon', 'David', 'Fabian',
  'Julian', 'Moritz', 'Niklas', 'Jakob', 'Dominik', 'Philipp', 'Benedikt', 'Valentin',
  'Raphael', 'Lorenz', 'Kilian', 'Marcel', 'Patrick', 'Daniel', 'Christoph', 'Thomas',
  'Martin', 'Johannes', 'Alexander', 'Manuel', 'Markus', 'Bernhard', 'Georg', 'Konstantin',
  'Quirin', 'Vincent', 'Anton', 'Emil', 'Theo', 'Noah', 'Ben', 'Finn', 'Luca', 'Tim', 'Jan',
  'Nico', 'Marco', 'Oliver', 'Kevin', 'Dennis', 'Sven', 'Robin', 'Timo', 'Pascal', 'Leonhard',
  'Severin', 'Ferdinand', 'Clemens', 'Gregor', 'Hannes', 'Jannik', 'Lennart', 'Mats', 'Ole',
  'Till', 'Benjamin', 'Samuel', 'Adrian', 'Mario', 'René', 'Lars', 'Malte', 'Henrik', 'Erik',
  'Jonathan', 'Korbinian', 'Vitus', 'Elia', 'Matteo', 'Aaron', 'Mika', 'Linus', 'Laurin',
  'Christian', 'Tom', 'Max', 'Joel', 'Jannis', 'Nils', 'Hendrik', 'Torben', 'Björn', 'Jens',
  'Kai', 'Marvin', 'Yannick', 'Steffen', 'Justin', 'Marlon', 'Jannes', 'Hauke', 'Bennet',
  'Lasse', 'Jasper', 'Johann', 'Karl', 'Friedrich', 'Rupert', 'Xaver', 'Alois', 'Leopold',
  'Maxim', 'Viktor', 'Ruben', 'Silas', 'Levi', 'Jona', 'Nick', 'Jamie', 'Luis', 'Oskar',
  'Arthur', 'Henry', 'Mattis', 'Janosch', 'Tilman', 'Merlin', 'Carlo', 'Marius', 'Leo',
  'Constantin', 'Jaron', 'Bastian', 'Gerrit', 'Sören', 'Arne', 'Fynn', 'Niclas', 'Mike',
  'Sascha', 'Danny', 'Fabio', 'Lennard', 'Joshua', 'Mirco', 'Tjark', 'Keno', 'Hagen',
  'Wendelin', 'Damian', 'Elian', 'Luke', 'Milan', 'Emilio', 'Nikolas', 'Raffael',
] as const

/** Ältere deutsche Vornamen (für Trainer und Mitarbeiter) */
export const OLDER_FIRST_NAMES = [
  'Frank', 'Jürgen', 'Uwe', 'Ralf', 'Dirk', 'Holger', 'Thorsten', 'Jörg', 'Carsten', 'Olaf',
  'Rainer', 'Wolfgang', 'Peter', 'Klaus', 'Bernd', 'Detlef', 'Hans', 'Heiko', 'Ingo', 'Mirko',
  'Norbert', 'Volker', 'Achim', 'Armin', 'Dieter', 'Horst', 'Helmut', 'Willi', 'Hermann',
  'Andreas', 'Michael', 'Stefan', 'Thomas', 'Markus', 'Christian', 'Torsten', 'Sven', 'Jens',
  'Marco', 'Oliver', 'Alexander', 'Matthias', 'Robert', 'Gerhard', 'Josef', 'Manfred', 'Rolf',
  'Harald', 'Axel', 'Kai', 'Tobias', 'Daniel', 'Florian', 'Sebastian', 'Martin', 'Ulrich',
] as const

/** Deutsche Nachnamen aus allen Regionen */
export const LAST_NAMES = [
  'Müller', 'Schmid', 'Huber', 'Gruber', 'Wagner', 'Bauer', 'Pichler', 'Steiner', 'Moser',
  'Mayer', 'Hofer', 'Leitner', 'Berger', 'Fuchs', 'Eder', 'Fischer', 'Schwarz', 'Weber',
  'Winkler', 'Brunner', 'Lang', 'Baumgartner', 'Auer', 'Binder', 'Lechner', 'Wolf', 'Wallner',
  'Aigner', 'Ebner', 'Koller', 'Lehner', 'Haas', 'Schuster', 'Holzer', 'Reiter', 'Wimmer',
  'Egger', 'Mair', 'Hofbauer', 'Schneider', 'Hoffmann', 'Koch', 'Richter', 'Klein', 'Neumann',
  'Zimmermann', 'Braun', 'Krüger', 'Hofmann', 'Hartmann', 'Lange', 'Schmitt', 'Werner',
  'Krause', 'Meier', 'Lehmann', 'Köhler', 'Herrmann', 'König', 'Walter', 'Kaiser', 'Peters',
  'Seidl', 'Strasser', 'Kirchner', 'Riedl', 'Grill', 'Stadler', 'Haider', 'Kraus', 'Gassner',
  'Brandstätter', 'Thaler', 'Rainer', 'Unterberger', 'Oberhofer', 'Sommer', 'Winter', 'Vogel',
  'Frank', 'Beck', 'Busch', 'Albrecht', 'Jung', 'Hahn', 'Vogt', 'Graf', 'Engel', 'Sauer',
  'Ziegler', 'Roth', 'Kuhn', 'Pohl', 'Kern', 'Lindner', 'Fellner', 'Pfeiffer', 'Hauser',
  'Ortner', 'Kastner', 'Pucher', 'Wieser', 'Prinz', 'Feichtinger', 'Neubauer', 'Rauch',
  'Bichler', 'Danner', 'Sailer', 'Tauber', 'Weiß', 'Kofler', 'Lutz', 'Maurer', 'Dorfer',
  'Schulz', 'Becker', 'Schäfer', 'Schröder', 'Schmitz', 'Schulze', 'Maier', 'Scholz', 'Möller',
  'Schubert', 'Friedrich', 'Keller', 'Günther', 'Lorenz', 'Baumann', 'Franke', 'Simon',
  'Ludwig', 'Böhm', 'Martin', 'Schumacher', 'Krämer', 'Stein', 'Jäger', 'Otto', 'Groß',
  'Seidel', 'Heinrich', 'Brandt', 'Schreiber', 'Schulte', 'Dietrich', 'Kühn', 'Horn',
  'Bergmann', 'Voigt', 'Arnold', 'Wolff', 'Ernst', 'Fiedler', 'Brinkmann', 'Petersen', 'Kremer',
  'Hansen', 'Grimm', 'Böttcher', 'Janssen', 'Hinrichs', 'Ahrens', 'Harms', 'Thiele', 'Lüdtke',
  'Wendt', 'Behrens', 'Brandes', 'Bruns', 'Claussen', 'Dirks', 'Ehlers', 'Evers', 'Frerichs',
  'Gerdes', 'Hinz', 'Ewers', 'Meyer', 'Kleine', 'Overbeck', 'Terhorst', 'Wessels', 'Hülsmann',
  'Kamps', 'Rademacher', 'Steinbach', 'Schürmann', 'Brüggemann', 'Hölscher', 'Niehaus',
  'Elsner', 'Kemper', 'Lehnert', 'Kretschmer', 'Ulbrich', 'Scholze', 'Pietsch', 'Teichmann',
  'Haupt', 'Rieger', 'Hiller', 'Wörle', 'Kistler', 'Bachmeier', 'Obermaier', 'Reischl', 'Zeller',
  'Stöckl', 'Sedlmeier', 'Mittermaier', 'Steinberger', 'Hagn', 'Brenner', 'Dengler', 'Eichhorn',
  'Fleischer', 'Gebhardt', 'Hammer', 'Kessler', 'Kolb', 'Lenz', 'Marx', 'Nagel', 'Ott', 'Pfaff',
  'Reinhardt', 'Rupp', 'Schott', 'Siebert', 'Stark', 'Thoma', 'Ulrich', 'Wenzel', 'Witt',
  'Wurm', 'Zahn', 'Bock', 'Dörr', 'Eckert', 'Fink', 'Geiger', 'Heller', 'Jahn', 'Kunz', 'Löffler',
  'Mohr', 'Nowak', 'Popp', 'Rapp', 'Sander', 'Trautmann', 'Vetter', 'Weigel', 'Wild', 'Abel',
] as const

const AUT_LAST = [
  'Gruber', 'Huber', 'Bauer', 'Wagner', 'Pichler', 'Steiner', 'Moser', 'Mayer', 'Hofer',
  'Leitner', 'Berger', 'Eder', 'Fischer', 'Schmid', 'Winkler', 'Weber', 'Schwarz', 'Maier',
  'Reiter', 'Mayr', 'Egger', 'Brunner', 'Lang', 'Auer', 'Binder', 'Lechner', 'Wallner', 'Aigner',
  'Ebner', 'Koller', 'Lehner', 'Haas', 'Schuster', 'Holzer', 'Strasser', 'Kofler', 'Riegler',
  'Thaler', 'Haider', 'Wieser', 'Pöll', 'Fellner', 'Lackner', 'Hackl', 'Kogler', 'Trummer',
  'Gassner', 'Unterberger', 'Rainer', 'Oberhofer', 'Pucher', 'Feichtinger', 'Neubauer', 'Prinz',
  'Rauch', 'Bichler', 'Sailer', 'Tauber', 'Kastner', 'Ortner', 'Pfeifer', 'Hauser', 'Grill',
  'Stadler', 'Kirchmayr', 'Hörmann', 'Url', 'Pirker', 'Pesendorfer', 'Gangl', 'Zöhrer',
  'Weißenböck', 'Hinterleitner', 'Mitterer', 'Pölzl', 'Rieder', 'Sturm', 'Wurzer', 'Zangerl',
] as const

const AUT_FIRST = [
  'Lukas', 'Florian', 'Stefan', 'Michael', 'Christoph', 'Daniel', 'Markus', 'Andreas', 'Thomas',
  'Martin', 'Manuel', 'Philipp', 'David', 'Patrick', 'Dominik', 'Matthias', 'Sebastian',
  'Alexander', 'Julian', 'Fabian', 'Simon', 'Raphael', 'Jakob', 'Maximilian', 'Tobias',
  'Valentin', 'Elias', 'Leon', 'Paul', 'Felix', 'Niklas', 'Moritz', 'Kilian', 'Lorenz',
  'Benedikt', 'Clemens', 'Leopold', 'Ferdinand', 'Vincent', 'Luca', 'Nico', 'Marco', 'Kevin',
  'Mario', 'René', 'Bernhard', 'Georg', 'Konstantin', 'Severin', 'Gregor', 'Hannes', 'Jonas',
  'Samuel', 'Adrian', 'Marcel', 'Christian', 'Johannes', 'Matteo', 'Noah', 'Emil',
] as const

const SUI_FIRST = [
  'Luca', 'Noah', 'Leon', 'Levin', 'Nico', 'Jan', 'Joel', 'Fabian', 'Simon', 'Lukas', 'Silvan',
  'Reto', 'Marco', 'Remo', 'Dario', 'Andrin', 'Gian', 'Flavio', 'Cédric', 'Yannick', 'Kevin',
  'Michel', 'Pascal', 'Raphael', 'Samuel', 'Nicolas', 'Mathias', 'Florian', 'Manuel', 'Severin',
  'Benjamin', 'Lars', 'Elias', 'Jonas', 'Tim', 'Timo', 'Loris', 'Mauro', 'Ramon', 'Fabio',
  'Alessandro', 'Nils', 'David', 'Jérémy', 'Gaël', 'Loïc', 'Bastien', 'Livio', 'Aron', 'Janis',
] as const

const SUI_LAST = [
  'Müller', 'Meier', 'Schmid', 'Keller', 'Weber', 'Huber', 'Meyer', 'Schneider', 'Steiner',
  'Fischer', 'Gerber', 'Brunner', 'Baumann', 'Zimmermann', 'Moser', 'Wyss', 'Graf', 'Roth',
  'Kälin', 'Bachmann', 'Bühler', 'Hofmann', 'Suter', 'Marti', 'Bieri', 'Gisler', 'Zbinden',
  'Ammann', 'Lüthi', 'Arnold', 'Egli', 'Wenger', 'Kunz', 'Zürcher', 'Hess', 'Imhof', 'Bosshard',
  'Fässler', 'Rüegg', 'Ackermann', 'Bürgi', 'Odermatt', 'Studer', 'Wüthrich', 'Zaugg', 'Brügger',
  'Schürch', 'Tanner', 'Vogel', 'Eberle', 'Stucki', 'Hug', 'Iten', 'Senn', 'Siegenthaler',
  'Schwab', 'Zollinger', 'Ruch', 'Hürlimann', 'Rochat', 'Monnier', 'Perret', 'Bonvin', 'Pittet',
  'Jaquet', 'Chappuis', 'Cuche', 'Dubey', 'Rapin', 'Clerc', 'Rossier', 'Bernasconi',
  'Pedrazzini', 'Rusconi', 'Ghisletta', 'Lombardi',
] as const

const LUX_FIRST = [
  'Lars', 'Laurent', 'Tom', 'Ben', 'Max', 'Luca', 'Noah', 'Gilles', 'Yann', 'Kevin', 'Jeff',
  'Christophe', 'Mathias', 'Dirk', 'Marc', 'Steve', 'Tiago', 'Rúben', 'Diogo', 'Leandro',
  'Olivier', 'Eric', 'Michel', 'Pol', 'Joé', 'Mick', 'Sven', 'Philippe', 'Vincent', 'Dylan',
] as const

const LUX_LAST = [
  'Schmit', 'Muller', 'Weber', 'Wagner', 'Hoffmann', 'Thill', 'Schmitz', 'Reuter', 'Kremer',
  'Klein', 'Becker', 'Schroeder', 'Steffen', 'Hansen', 'Weis', 'Kieffer', 'Majerus', 'Theis',
  'Reding', 'Faber', 'Feller', 'Kirsch', 'Molitor', 'Dupont', 'Da Silva', 'Pereira', 'Ferreira',
  'Martins', 'Gomes', 'Thinnes', 'Wirtgen', 'Bettendorf', 'Fixmer', 'Goedert', 'Hilger',
  'Konsbruck', 'Lentz', 'Meyers', 'Nilles', 'Pletschette', 'Schiltz', 'Wolter',
] as const

const LIE_LAST = [
  'Büchel', 'Frick', 'Hasler', 'Kaiser', 'Marxer', 'Ospelt', 'Wolfinger', 'Vogt', 'Beck',
  'Gassner', 'Meier', 'Ritter', 'Schädler', 'Sele', 'Wanger', 'Kranz', 'Matt', 'Negele',
  'Oehri', 'Quaderer', 'Batliner', 'Kindle', 'Malin', 'Näscher', 'Risch', 'Thöny', 'Walser',
  'Wohlwend', 'Eberle', 'Göppel', 'Lampert', 'Nigg', 'Schurte', 'Biedermann', 'Hoop', 'Bühler',
  'Bürzle', 'Kieber', 'Marock',
] as const

const NED_FIRST = [
  'Daan', 'Sem', 'Thijs', 'Bram', 'Jesse', 'Ruben', 'Stijn', 'Lars', 'Joris', 'Wout', 'Jelle',
  'Niels', 'Koen', 'Rick', 'Bas', 'Sven', 'Tygo', 'Milan', 'Jens', 'Arne', 'Luuk', 'Teun', 'Gijs',
  'Max', 'Tim', 'Lucas', 'Finn', 'Levi', 'Noah', 'Mees', 'Siem', 'Jasper', 'Floris', 'Joep',
  'Ties', 'Rens', 'Pim', 'Wessel', 'Matthijs', 'Jurre', 'Thom', 'Dirk', 'Youri', 'Kevin',
] as const

const NED_LAST = [
  'Jansen', 'de Vries', 'van den Berg', 'Bakker', 'Janssen', 'Visser', 'Smit', 'Meijer',
  'de Boer', 'Mulder', 'de Groot', 'Bos', 'Vos', 'Hendriks', 'van Leeuwen', 'Dekker', 'Brouwer',
  'de Wit', 'Dijkstra', 'Smits', 'de Graaf', 'van der Meer', 'van der Linden', 'Kok', 'Jacobs',
  'de Haan', 'Vermeulen', 'van den Heuvel', 'van der Veen', 'van den Broek', 'de Bruijn',
  'van der Heijden', 'Schouten', 'van Beek', 'Willems', 'van Vliet', 'Hoekstra', 'Maas',
  'Verhoeven', 'Koster', 'van Dam', 'van der Wal', 'Prins', 'Blom', 'Huisman', 'Kuipers',
  'van Wijk', 'Post', 'Kuiper', 'Veenstra', 'van den Brink', 'Scholten', 'Martens', 'Vonk',
  'Timmermans', 'Groen', 'Bosman', 'Wouters', 'Verbeek', 'Hermans', 'Koning', 'Verschoor',
  'Molenaar', 'van Dalen', 'van Rijn', 'Kroon', 'Mol', 'Jonker', 'Sanders', 'van Os',
] as const

const BEL_FIRST = [
  'Arthur', 'Louis', 'Jules', 'Victor', 'Lucas', 'Noah', 'Adam', 'Liam', 'Mathis', 'Thibault',
  'Wout', 'Jens', 'Senne', 'Lander', 'Seppe', 'Arne', 'Ruben', 'Maxime', 'Pieter', 'Michiel',
  'Toon', 'Simon', 'Robbe', 'Kobe', 'Brecht', 'Cédric', 'Olivier', 'Laurent', 'Bram', 'Jarne',
  'Lenny', 'Nathan', 'Elias', 'Matthias', 'Hugo',
] as const

const BEL_LAST = [
  'Peeters', 'Janssens', 'Maes', 'Jacobs', 'Willems', 'Claes', 'Goossens', 'Wouters', 'De Smet',
  'Dubois', 'Lambert', 'Dupont', 'Vermeulen', 'Van Damme', 'Hermans', 'Pauwels', 'Desmet',
  'Leclercq', 'Michiels', 'Vandenberghe', 'De Clercq', 'Lemaire', 'Dumont', 'Lejeune',
  'Declercq', 'Verhaegen', 'Wuyts', 'Aerts', 'De Backer', 'Van den Broeck', 'Segers', 'Coppens',
  'Hendrickx', 'Smets', 'Stevens', 'Van Hecke', 'Verstraete', 'Bogaert', 'Renard', 'Delvaux',
  'Gilson', 'Claeys', 'Cools', 'De Wolf', 'Lauwers', 'Nys', 'Thys', 'Van Acker',
] as const

const FRA_FIRST = [
  'Lucas', 'Hugo', 'Théo', 'Mathis', 'Antoine', 'Maxime', 'Julien', 'Clément', 'Romain',
  'Nathan', 'Yanis', 'Florian', 'Quentin', 'Adrien', 'Rayan', 'Baptiste', 'Loïc', 'Thomas',
  'Alexandre', 'Nicolas', 'Mathieu', 'Kévin', 'Jordan', 'Enzo', 'Louis', 'Valentin', 'Benoît',
  'Jérémy', 'Sébastien', 'Arnaud', 'Cédric', 'Damien', 'Guillaume', 'Samuel', 'Axel', 'Tom',
  'Noé', 'Malik', 'Ilan', 'Moussa', 'Bilal', 'Amine', 'Steve', 'Yannick', 'Jonathan', 'Killian',
  'Mehdi', 'Ibrahim', 'Gaëtan', 'Corentin',
] as const

const FRA_LAST = [
  'Martin', 'Bernard', 'Dubois', 'Robert', 'Richard', 'Petit', 'Durand', 'Leroy', 'Moreau',
  'Laurent', 'Lefebvre', 'Michel', 'David', 'Bertrand', 'Roux', 'Vincent', 'Fournier', 'Morel',
  'Girard', 'Lefèvre', 'Mercier', 'Dupont', 'Lambert', 'Bonnet', 'François', 'Legrand',
  'Garnier', 'Faure', 'Rousseau', 'Guérin', 'Roussel', 'Perrin', 'Morin', 'Gauthier', 'Dumont',
  'Fontaine', 'Robin', 'Masson', 'Boyer', 'Lemaire', 'Duval', 'Joly', 'Gautier', 'Roche',
  'Noël', 'Meunier', 'Marchand', 'Dufour', 'Blanchard', 'Barbier', 'Brun', 'Dumas', 'Brunet',
  'Leroux', 'Colin', 'Renard', 'Arnaud', 'Rolland', 'Caron', 'Aubert', 'Giraud', 'Leclerc',
  'Bourgeois', 'Renaud', 'Lemoine', 'Picard', 'Gaillard', 'Lacroix', 'Fabre', 'Dupuis',
  'Hubert', 'Rivière', 'Le Gall', 'Moulin', 'Lecomte', 'Fleury', 'Carpentier', 'Maillard',
  'Vasseur', 'Prévost', 'Poirier', 'Charpentier', 'Diallo', 'Camara', 'Traoré', 'Coulibaly',
  'Cissé', 'Diarra', 'Fofana', 'Doucouré', 'Benali', 'Haddad', 'Belkacem', 'Mansour',
] as const

const ESP_FIRST = [
  'Javier', 'Sergio', 'Pablo', 'Álvaro', 'Diego', 'Adrián', 'Hugo', 'Iker', 'Marcos', 'Rubén',
  'Óscar', 'Raúl', 'Unai', 'Gonzalo', 'Mario', 'Aitor', 'Íñigo', 'Borja', 'Andrés', 'Alejandro',
  'Daniel', 'David', 'Carlos', 'Jorge', 'Manuel', 'Miguel', 'Alberto', 'Fernando', 'Víctor',
  'Iván', 'Jaime', 'Ángel', 'Rafael', 'Martín', 'Lucas', 'Mateo', 'Nicolás', 'Héctor', 'Asier',
  'Ander', 'Gorka', 'Joan', 'Pau', 'Jordi', 'Marc',
] as const

const ESP_LAST = [
  'García', 'Rodríguez', 'González', 'Fernández', 'López', 'Martínez', 'Sánchez', 'Pérez',
  'Gómez', 'Martín', 'Jiménez', 'Ruiz', 'Hernández', 'Díaz', 'Moreno', 'Muñoz', 'Álvarez',
  'Romero', 'Gutiérrez', 'Navarro', 'Domínguez', 'Vázquez', 'Gil', 'Ramírez', 'Serrano',
  'Blanco', 'Molina', 'Morales', 'Ortega', 'Delgado', 'Castro', 'Ortiz', 'Rubio', 'Marín',
  'Sanz', 'Núñez', 'Medina', 'Garrido', 'Cortés', 'Castillo', 'Lozano', 'Guerrero', 'Cano',
  'Prieto', 'Méndez', 'Calvo', 'Gallego', 'León', 'Márquez', 'Peña', 'Flores', 'Cabrera',
  'Campos', 'Vega', 'Fuentes', 'Diez', 'Caballero', 'Nieto', 'Aguilar', 'Pascual', 'Santana',
  'Herrero', 'Montero', 'Hidalgo', 'Giménez', 'Ibáñez', 'Ferrer', 'Durán', 'Mora', 'Arias',
  'Carmona', 'Crespo', 'Román', 'Pastor', 'Soto', 'Sáez', 'Velasco', 'Moya', 'Parra', 'Esteban',
  'Bravo', 'Gallardo', 'Rojas', 'Arrieta', 'Echeverría', 'Urrutia', 'Zubizarreta',
] as const

const POR_FIRST = [
  'João', 'Tiago', 'Rafael', 'Diogo', 'Gonçalo', 'Rúben', 'Nuno', 'André', 'Bruno', 'Pedro',
  'Vítor', 'Fábio', 'Hélder', 'Ricardo', 'Duarte', 'Francisco', 'Rodrigo', 'Tomás', 'Leandro',
  'Martim', 'Miguel', 'Rui', 'Luís', 'Paulo', 'Hugo', 'Daniel', 'José', 'Sérgio', 'Filipe',
  'Henrique', 'Gustavo', 'Afonso', 'Simão', 'Bernardo', 'Guilherme', 'Salvador', 'Dinis',
] as const

const POR_LAST = [
  'Santos', 'Ferreira', 'Pereira', 'Oliveira', 'Rodrigues', 'Martins', 'Sousa', 'Gonçalves',
  'Lopes', 'Marques', 'Alves', 'Almeida', 'Ribeiro', 'Pinto', 'Teixeira', 'Moreira', 'Correia',
  'Soares', 'Vieira', 'Monteiro', 'Cardoso', 'Rocha', 'Coelho', 'Cruz', 'Cunha', 'Pires',
  'Reis', 'Simões', 'Antunes', 'Matos', 'Fonseca', 'Machado', 'Tavares', 'Lourenço', 'Castro',
  'Figueiredo', 'Azevedo', 'Freitas', 'Barros', 'Domingues', 'Esteves', 'Gouveia', 'Nogueira',
  'Pacheco', 'Rebelo', 'Sequeira', 'Valente', 'Pinheiro', 'Brandão', 'Carneiro', 'Faria',
  'Mota', 'Sá', 'Vaz',
] as const

const ITA_FIRST = [
  'Alessandro', 'Lorenzo', 'Matteo', 'Andrea', 'Francesco', 'Leonardo', 'Riccardo', 'Tommaso',
  'Davide', 'Federico', 'Simone', 'Gabriele', 'Pietro', 'Marco', 'Luca', 'Giovanni', 'Stefano',
  'Nicola', 'Michele', 'Daniele', 'Antonio', 'Giuseppe', 'Salvatore', 'Vincenzo', 'Emanuele',
  'Edoardo', 'Fabio', 'Mattia', 'Christian', 'Filippo', 'Giacomo', 'Samuele', 'Diego', 'Elia',
  'Manuel', 'Alberto', 'Raffaele', 'Ciro', 'Dario', 'Valerio',
] as const

const ITA_LAST = [
  'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Ricci', 'Marino', 'Greco', 'Bruno',
  'Gallo', 'De Luca', 'Costa', 'Giordano', 'Rizzo', 'Lombardi', 'Moretti', 'Barbieri', 'Fontana',
  'Santoro', 'Mariani', 'Rinaldi', 'Caruso', 'Ferrara', 'Galli', 'Martini', 'Leone', 'Longo',
  'Gentile', 'Martinelli', 'Vitale', 'Lombardo', 'Serra', 'Coppola', 'De Santis', "D'Angelo",
  'Marchetti', 'Parisi', 'Ferri', 'Fabbri', 'Bianco', 'Marini', 'Grasso', 'Valentini',
  'Messina', 'Sala', 'De Angelis', 'Palumbo', 'Sanna', 'Farina', 'Rizzi', 'Monti', 'Cattaneo',
  'Morelli', 'Amato', 'Silvestri', 'Mazza', 'Testa', 'Grassi', 'Pellegrino', 'Carbone',
  'Giuliani', 'Benedetti', 'Barone', 'Rossetti', 'Montanari', 'Guerra', 'Palmieri', 'Bernardi',
  'Martino', 'Fiore', 'De Rosa', 'Ferretti', 'Bellini', 'Basile', 'Riva', 'Donati', 'Piras',
  'Battaglia', 'Sartori', 'Neri', 'Costantini', 'Milani', 'Pagano', 'Ruggiero', 'Sorrentino',
  "D'Amico", 'Orlando', 'Negri', 'Albertini', 'Lucchesi',
] as const

const ENG_FIRST = [
  'James', 'Oliver', 'Harry', 'Jack', 'George', 'Charlie', 'Thomas', 'Liam', 'Callum', 'Ryan',
  'Connor', 'Lewis', 'Jamie', 'Aidan', 'Owen', 'Ethan', 'Kieran', 'Sean', 'Rory', 'Joe', 'Ben',
  'Sam', 'Daniel', 'Luke', 'Matthew', 'Josh', 'Tom', 'Alfie', 'Archie', 'Freddie', 'Theo', 'Max',
  'Adam', 'Nathan', 'Jordan', 'Reece', 'Tyler', 'Kyle', 'Mason', 'Elliot', 'Harvey', 'Louis',
  'Billy', 'Danny', 'Toby', 'Joel', 'Jake', 'Will', 'Ollie', 'Finley', 'Jayden', 'Kai',
] as const

const ENG_LAST = [
  'Ashworth', 'Bramley', 'Carver', 'Dunmore', 'Ellison', 'Fairley', 'Gillard', 'Hartley',
  'Ingram', 'Kettering', 'Langford', 'Marston', 'Northcott', 'Pemberton', 'Radley', 'Sutcliffe',
  'Thornton', 'Whitlock', 'McAllister', 'Doherty', 'Blackwood', 'Cartwright', 'Eastwood',
  'Fenwick', 'Garside', 'Haworth', 'Kershaw', 'Lockwood', 'Mottram', 'Pickering', 'Seddon',
  'Wainwright', 'Yardley', 'Buckland', 'Dunstan', 'Harland', 'Lister', 'Moffat', 'Nuttall',
  'Oakley', 'Pilkington', 'Stanway', 'Tennant', 'Varley', 'Whitworth', 'Brearley', 'Sowerby',
  'Atherton', 'Bradshaw', 'Crossley', 'Fairclough', 'Greenhalgh', 'Hepworth', 'Holroyd',
  'Kenworthy', 'Lomax', 'Ormerod', 'Pennington', 'Rawlinson', 'Tattersall', 'Walmsley',
  'Barraclough', 'Dewhurst', 'Entwistle', 'Fothergill', 'Grimshaw', 'Hindle', 'Illingworth',
  'Kirkby', 'Marsden', 'Ogden', 'Priestley', 'Stansfield', 'Uttley', 'Wadsworth', 'Ackroyd',
  'Birtwistle', 'Cawthorne', 'Gledhill', 'Horrocks', 'Walsh', 'Doyle', 'Hughes', 'Reid',
] as const

const USA_FIRST = [
  'Tyler', 'Brandon', 'Caden', 'Cole', 'Ethan', 'Logan', 'Hunter', 'Dylan', 'Austin', 'Mason',
  'Jackson', 'Carter', 'Bryce', 'Chase', 'Trevor', 'Garrett', 'Cameron', 'Miles', 'Malik',
  'Andre', 'Marcus', 'Diego', 'Luis', 'Carlos', 'Jesús', 'Isaiah', 'Elijah', 'Gavin', 'Wyatt',
  'Brody', 'Jaylen', 'Owen', 'Noah', 'Aiden',
] as const

const USA_LAST = [
  'Miller', 'Davis', 'Anderson', 'Thompson', 'Clark', 'Young', 'Allen', 'Morales', 'Ramirez',
  'Hill', 'Scott', 'Price', 'Bennett', 'Carter', 'Foster', 'Parker', 'Bailey', 'Cooper', 'Reed',
  'Coleman', 'Patterson', 'Hayes', 'Sullivan', 'Wallace', 'Griffin', 'Graham', 'Gibson', 'Ellis',
  'Tucker', 'Porter', 'Hunter', 'Hicks', 'Crawford', 'Boyd', 'Warren', 'Dixon', 'Burns',
  'Holmes', 'Daniels', 'Nichols', 'Knight', 'Ferguson', 'Hawkins', 'Perkins', 'Hudson',
  'Gardner', 'Stephens', 'Payne', 'Pierce', 'Matthews', 'Willis', 'Olson', 'Carroll', 'Snyder',
  'Cunningham', 'Fuentes', 'Gutierrez', 'Castillo', 'Mendoza', 'Delgado',
] as const

const BRA_FIRST = [
  'Matheus', 'Gabriel', 'Lucas', 'Felipe', 'Gustavo', 'Thiago', 'Rafael', 'Leonardo', 'Bruno',
  'Diego', 'Rodrigo', 'Vitor', 'Caio', 'Igor', 'Murilo', 'Wesley', 'Everton', 'Douglas', 'Renan',
  'Guilherme', 'Henrique', 'Arthur', 'Luiz', 'Eduardo', 'Danilo', 'Marcelo', 'Fernando', 'Pedro',
  'Caíque', 'Kauã', 'Yan', 'Luan', 'Talles', 'Natan', 'Davi', 'Enzo', 'Ítalo', 'Wellington',
] as const

const BRA_LAST = [
  'Souza', 'Rodrigues', 'Ferreira', 'Pereira', 'Lima', 'Gomes', 'Ribeiro', 'Martins', 'Rocha',
  'Almeida', 'Nascimento', 'Araújo', 'Barbosa', 'Cardoso', 'Moreira', 'Mendes', 'Freitas',
  'Teixeira', 'Vieira', 'Monteiro', 'Correia', 'Batista', 'Moraes', 'Pinto', 'Cavalcanti',
  'Campos', 'Azevedo', 'Machado', 'Fernandes', 'Ramos', 'Castro', 'Duarte', 'Aguiar', 'Andrade',
  'Bezerra', 'Borges', 'Brito', 'Cavalcante', 'Coutinho', 'Farias', 'Guimarães', 'Leite',
  'Medeiros', 'Nogueira', 'Pacheco', 'Prado', 'Queiroz', 'Rezende', 'Siqueira', 'Tavares',
] as const

const DEN_FIRST = [
  'Mads', 'Rasmus', 'Kasper', 'Mikkel', 'Mathias', 'Frederik', 'Jonas', 'Christian', 'Andreas',
  'Oliver', 'Magnus', 'Emil', 'Lucas', 'William', 'Victor', 'Nikolaj', 'Anders', 'Jesper',
  'Morten', 'Søren', 'Thomas', 'Martin', 'Simon', 'Jeppe', 'Mikael', 'Anton', 'Oscar', 'Malthe',
  'Gustav', 'Sebastian', 'Tobias', 'Kristoffer',
] as const

const DEN_LAST = [
  'Nielsen', 'Jensen', 'Hansen', 'Pedersen', 'Andersen', 'Larsen', 'Sørensen', 'Rasmussen',
  'Jørgensen', 'Petersen', 'Madsen', 'Olsen', 'Thomsen', 'Christiansen', 'Johansen', 'Møller',
  'Mortensen', 'Knudsen', 'Jakobsen', 'Mikkelsen', 'Frederiksen', 'Laursen', 'Henriksen',
  'Lund', 'Holm', 'Schmidt', 'Clausen', 'Svendsen', 'Andreasen', 'Iversen', 'Østergaard',
  'Jeppesen', 'Dahl', 'Bach', 'Lauridsen', 'Damgaard', 'Kjeldsen', 'Bertelsen', 'Vinther',
] as const

const SWE_FIRST = [
  'Erik', 'Oscar', 'Viktor', 'Gustav', 'Filip', 'Albin', 'Isak', 'Elias', 'Hugo', 'Lucas', 'Axel',
  'Anton', 'Ludvig', 'Emil', 'Jonathan', 'Simon', 'Linus', 'Oliver', 'Alexander', 'Johan',
  'Andreas', 'Marcus', 'Jesper', 'Fredrik', 'Mattias', 'Niklas', 'Rasmus', 'Samuel', 'Hampus',
  'Melker', 'Love', 'Noah', 'Adam', 'Sixten',
] as const

const SWE_LAST = [
  'Johansson', 'Andersson', 'Karlsson', 'Nilsson', 'Eriksson', 'Olsson', 'Persson', 'Svensson',
  'Gustafsson', 'Pettersson', 'Jonsson', 'Jansson', 'Hansson', 'Bengtsson', 'Jönsson',
  'Lindberg', 'Jakobsson', 'Magnusson', 'Lindström', 'Lindqvist', 'Nyström', 'Bergström',
  'Sandberg', 'Lindgren', 'Axelsson', 'Lundberg', 'Lundgren', 'Mattsson', 'Berglund',
  'Fredriksson', 'Sandström', 'Henriksson', 'Sjöberg', 'Wallin', 'Engström', 'Danielsson',
  'Håkansson', 'Björk', 'Bergman', 'Fransson', 'Nordström', 'Söderberg', 'Ström', 'Holmberg',
  'Sundberg', 'Nyberg', 'Hedlund', 'Åberg', 'Dahlberg', 'Ekström',
] as const

const NOR_FIRST = [
  'Mathias', 'Jonas', 'Sindre', 'Kristian', 'Magnus', 'Ole', 'Henrik', 'Emil', 'Tobias',
  'Martin', 'Andreas', 'Fredrik', 'Jørgen', 'Håkon', 'Even', 'Eirik', 'Vegard', 'Sivert',
  'Torbjørn', 'Kristoffer', 'Markus', 'Erlend', 'Aksel', 'Oskar', 'Jakob', 'Sondre', 'Brede',
  'Stian', 'Morten', 'Lars',
] as const

const NOR_LAST = [
  'Hansen', 'Johansen', 'Olsen', 'Larsen', 'Andersen', 'Pedersen', 'Nilsen', 'Kristiansen',
  'Jensen', 'Karlsen', 'Johnsen', 'Pettersen', 'Haugen', 'Hagen', 'Johannessen', 'Andreassen',
  'Jacobsen', 'Halvorsen', 'Jørgensen', 'Dahl', 'Lie', 'Moen', 'Strand', 'Lund', 'Bakken',
  'Iversen', 'Nygaard', 'Sæther', 'Strøm', 'Holm', 'Aas', 'Myhre', 'Lunde', 'Tangen', 'Vik',
  'Fossum', 'Kvamme', 'Rønning', 'Solheim', 'Brekke', 'Eide', 'Fjeld',
] as const

const POL_FIRST = [
  'Jakub', 'Kacper', 'Bartosz', 'Mateusz', 'Piotr', 'Krzysztof', 'Kamil', 'Łukasz', 'Marcin',
  'Paweł', 'Tomasz', 'Michał', 'Adam', 'Szymon', 'Filip', 'Wojciech', 'Patryk', 'Dawid',
  'Damian', 'Maciej', 'Grzegorz', 'Rafał', 'Sebastian', 'Przemysław', 'Dominik', 'Hubert',
  'Igor', 'Oskar', 'Antoni', 'Franciszek', 'Wiktor', 'Karol', 'Konrad', 'Artur', 'Marek',
  'Daniel', 'Krystian', 'Mikołaj', 'Arkadiusz',
] as const

const POL_LAST = [
  'Nowak', 'Kowalski', 'Wiśniewski', 'Wójcik', 'Kowalczyk', 'Kamiński', 'Zieliński',
  'Szymański', 'Woźniak', 'Dąbrowski', 'Kozłowski', 'Jankowski', 'Mazur', 'Wojciechowski',
  'Kwiatkowski', 'Krawczyk', 'Kaczmarek', 'Piotrowski', 'Grabowski', 'Zając', 'Pawłowski',
  'Michalski', 'Król', 'Wieczorek', 'Jabłoński', 'Wróbel', 'Nowakowski', 'Majewski',
  'Olszewski', 'Stępień', 'Malinowski', 'Jaworski', 'Adamczyk', 'Nowicki', 'Pawlak', 'Górski',
  'Witkowski', 'Walczak', 'Sikora', 'Baran', 'Rutkowski', 'Michalak', 'Szewczyk', 'Ostrowski',
  'Tomaszewski', 'Pietrzak', 'Wróblewski', 'Jasiński', 'Marciniak', 'Sadowski', 'Zawadzki',
  'Jakubowski', 'Wilk', 'Chmielewski', 'Włodarczyk', 'Borkowski', 'Sokołowski', 'Szczepański',
  'Sawicki', 'Kucharski', 'Kalinowski',
] as const

const CZE_FIRST = [
  'Tomáš', 'Jakub', 'Ondřej', 'Lukáš', 'Petr', 'Jan', 'Martin', 'Pavel', 'Jiří', 'Michal',
  'David', 'Adam', 'Matěj', 'Vojtěch', 'Filip', 'Daniel', 'Marek', 'Josef', 'Václav', 'Radek',
  'Patrik', 'Antonín', 'Dominik', 'Šimon', 'Vít', 'Roman', 'Štěpán', 'Libor', 'Aleš', 'Zdeněk',
] as const

const CZE_LAST = [
  'Novák', 'Svoboda', 'Novotný', 'Dvořák', 'Černý', 'Procházka', 'Kučera', 'Veselý', 'Horák',
  'Němec', 'Pokorný', 'Pospíšil', 'Hájek', 'Jelínek', 'Král', 'Růžička', 'Beneš', 'Fiala',
  'Sedláček', 'Doležal', 'Zeman', 'Kolář', 'Navrátil', 'Čermák', 'Vaněk', 'Urban', 'Blažek',
  'Kříž', 'Kovář', 'Bartoš', 'Vlček', 'Polák', 'Musil', 'Kopecký', 'Šimek', 'Konečný', 'Malý',
  'Holub', 'Štěpánek', 'Kadlec', 'Dostál', 'Soukup', 'Šťastný', 'Mareš', 'Moravec', 'Sýkora',
  'Tichý', 'Valenta', 'Vávra', 'Matoušek', 'Bláha', 'Říha', 'Ševčík', 'Bureš', 'Hruška', 'Mašek',
] as const

const HUN_FIRST = [
  'Bence', 'Dániel', 'Ádám', 'Levente', 'Máté', 'Dávid', 'Balázs', 'Gergő', 'Péter', 'Tamás',
  'Zoltán', 'Attila', 'Krisztián', 'Gábor', 'László', 'Norbert', 'Roland', 'Zsolt', 'Barnabás',
  'Botond', 'Márk', 'Milán', 'Kristóf', 'Benedek', 'Marcell', 'Olivér', 'Csaba', 'Áron',
  'Szabolcs', 'Richárd',
] as const

const HUN_LAST = [
  'Nagy', 'Kovács', 'Tóth', 'Szabó', 'Horváth', 'Varga', 'Kiss', 'Molnár', 'Németh', 'Farkas',
  'Balogh', 'Papp', 'Takács', 'Juhász', 'Lakatos', 'Mészáros', 'Oláh', 'Simon', 'Rácz', 'Fekete',
  'Szilágyi', 'Török', 'Fehér', 'Balázs', 'Gál', 'Kis', 'Szűcs', 'Kocsis', 'Pintér', 'Fodor',
  'Sipos', 'Magyar', 'Lukács', 'Gulyás', 'Biró', 'Katona', 'Jakab', 'Bogdán', 'Sándor', 'Boros',
  'Fazekas', 'Kelemen', 'Antal', 'Orosz', 'Somogyi', 'Fülöp', 'Veres', 'Budai', 'Hegedűs',
  'Deák', 'Bálint', 'Illés', 'Vincze', 'Hajdu', 'Pásztor',
] as const

const CRO_FIRST = [
  'Luka', 'Ivan', 'Marko', 'Josip', 'Ante', 'Mateo', 'Petar', 'Nikola', 'Dario', 'Filip',
  'Domagoj', 'Tomislav', 'Stjepan', 'Mario', 'Karlo', 'Lovro', 'Duje', 'Borna', 'Matija',
  'Antonio', 'Bruno', 'Dominik', 'Fran', 'Leon', 'Roko', 'Toni', 'Jakov', 'Krešimir', 'Hrvoje',
  'Igor', 'Zvonimir', 'Marin', 'Mislav', 'Damir', 'Vedran',
] as const

const CRO_LAST = [
  'Horvat', 'Kovačević', 'Babić', 'Marić', 'Jurić', 'Novak', 'Knežević', 'Vuković', 'Marković',
  'Petrović', 'Tomić', 'Pavlović', 'Božić', 'Blažević', 'Grgić', 'Pavić', 'Radić', 'Perić',
  'Šarić', 'Lovrić', 'Vidović', 'Bošnjak', 'Jukić', 'Barišić', 'Brkić', 'Mikulić', 'Galić',
  'Rukavina', 'Jelić', 'Kos', 'Martinović', 'Čorić', 'Brajković', 'Lončar', 'Bašić', 'Matković',
  'Klarić', 'Mandić', 'Šimunović', 'Vrdoljak', 'Zorić', 'Đurić', 'Ivanković',
] as const

const SRB_FIRST = [
  'Nikola', 'Stefan', 'Marko', 'Luka', 'Aleksandar', 'Nemanja', 'Miloš', 'Filip', 'Lazar',
  'Uroš', 'Dušan', 'Strahinja', 'Vuk', 'Jovan', 'Dejan', 'Srđan', 'Milan', 'Predrag', 'Vladimir',
  'Bojan', 'Đorđe', 'Ognjen', 'Mihajlo', 'Andrija', 'Veljko', 'Petar', 'Ivan', 'Mladen', 'Zoran',
  'Goran', 'Igor', 'Darko', 'Branislav', 'Nenad', 'Sava',
] as const

const SRB_LAST = [
  'Jovanović', 'Petrović', 'Nikolić', 'Marković', 'Đorđević', 'Stojanović', 'Ilić', 'Pavlović',
  'Milošević', 'Popović', 'Đokić', 'Živković', 'Todorović', 'Lazić', 'Kostić', 'Ristić',
  'Mitrović', 'Simić', 'Radovanović', 'Obradović', 'Mladenović', 'Lukić', 'Milenković', 'Savić',
  'Stevanović', 'Vasić', 'Matić', 'Ivanović', 'Rajković', 'Grujić', 'Veljković', 'Tošić',
  'Krstić', 'Mićić', 'Gajić', 'Jevtić', 'Antić', 'Babović', 'Bogdanović', 'Cvetković',
  'Despotović', 'Erić', 'Filipović', 'Janković', 'Jeremić', 'Lalić', 'Marjanović', 'Mirković',
  'Nedeljković', 'Perović', 'Radosavljević', 'Rakić', 'Sekulić', 'Spasić', 'Vukadinović',
  'Zdravković',
] as const

const BIH_FIRST = [
  'Edin', 'Haris', 'Amar', 'Kenan', 'Emir', 'Adnan', 'Armin', 'Dženan', 'Ermin', 'Sead', 'Tarik',
  'Senad', 'Muhamed', 'Elvir', 'Mirza', 'Benjamin', 'Eldin', 'Anel', 'Dino', 'Damir', 'Amel',
  'Enis', 'Samir', 'Nermin', 'Jasmin', 'Asmir', 'Admir', 'Almir', 'Ervin', 'Hamza', 'Ajdin',
  'Faruk', 'Mehmed', 'Selmir', 'Aldin',
] as const

const BIH_LAST = [
  'Hodžić', 'Begić', 'Hadžić', 'Delić', 'Kovačević', 'Mehmedović', 'Hasanović', 'Halilović',
  'Husić', 'Mujić', 'Omerović', 'Ahmetović', 'Alić', 'Imamović', 'Hasić', 'Mešić', 'Karić',
  'Kurtović', 'Bašić', 'Softić', 'Smajlović', 'Avdić', 'Mujakić', 'Muslić', 'Sinanović', 'Zulić',
  'Herić', 'Bajrić', 'Čolić', 'Duraković', 'Fejzić', 'Gušić', 'Kahrimanović', 'Mahmutović',
  'Mujkić', 'Nuhanović', 'Osmanović', 'Pašić', 'Ramić', 'Selimović', 'Topić', 'Veladžić',
] as const

const ALB_FIRST = [
  'Arbër', 'Ardit', 'Besart', 'Driton', 'Leart', 'Valon', 'Florent', 'Milot', 'Edon', 'Lirim',
  'Arlind', 'Albion', 'Bajram', 'Blerim', 'Dardan', 'Donat', 'Egzon', 'Elvis', 'Enis', 'Ermal',
  'Fatos', 'Gentrit', 'Ilir', 'Jetmir', 'Kushtrim', 'Liridon', 'Lorik', 'Mergim', 'Mirlind',
  'Nderim', 'Përparim', 'Rron', 'Shpëtim', 'Valmir', 'Visar', 'Ylber', 'Astrit', 'Besnik',
  'Agon', 'Altin', 'Arian', 'Endrit', 'Erjon', 'Gëzim', 'Klajdi',
] as const

const ALB_LAST = [
  'Krasniqi', 'Berisha', 'Gashi', 'Hoxha', 'Shala', 'Morina', 'Kelmendi', 'Bytyqi', 'Hasani',
  'Rexhepi', 'Shehu', 'Hyseni', 'Haliti', 'Ahmeti', 'Ramadani', 'Musliu', 'Rama', 'Zeka',
  'Avdiu', 'Bajrami', 'Kastrati', 'Hajrullahu', 'Dervishi', 'Llapi', 'Qerimi', 'Selmani',
  'Sylejmani', 'Tahiri', 'Uka', 'Aliu', 'Bekteshi', 'Dauti', 'Fazliu', 'Gjoni', 'Hajdari',
  'Ibrahimi', 'Kurti', 'Lushaku', 'Maloku', 'Osmani', 'Pllana', 'Rexha', 'Sejdiu', 'Ukaj', 'Vata',
  'Xhemajli', 'Zogaj', 'Daku', 'Zeqiri',
] as const

const GRE_FIRST = [
  'Giorgos', 'Dimitris', 'Kostas', 'Nikos', 'Giannis', 'Christos', 'Vasilis', 'Panagiotis',
  'Stelios', 'Andreas', 'Michalis', 'Thanasis', 'Petros', 'Loukas', 'Marios', 'Savvas',
  'Antonis', 'Fotis', 'Lefteris', 'Manolis', 'Alexandros', 'Konstantinos', 'Charalampos',
  'Spyros', 'Stavros', 'Theodoros', 'Pavlos', 'Apostolos', 'Ilias', 'Sotiris', 'Anastasios',
  'Evangelos', 'Lazaros', 'Angelos', 'Orestis',
] as const

const GRE_LAST = [
  'Papadakis', 'Konstantinou', 'Georgiou', 'Nikolaidis', 'Christodoulou', 'Vlachos', 'Antoniou',
  'Karagiannis', 'Mavridis', 'Stavrou', 'Theodorou', 'Kyriakou', 'Sotiriou', 'Pappas', 'Ioannou',
  'Charalambous', 'Demetriou', 'Panayiotou', 'Michail', 'Zervas', 'Oikonomou', 'Makris',
  'Papageorgiou', 'Dimitriou', 'Alexiou', 'Athanasiou', 'Vasileiou', 'Petrou', 'Angelopoulos',
  'Nikolaou', 'Karalis', 'Kouris', 'Lamprou', 'Mitropoulos', 'Panagiotopoulos', 'Psarras',
  'Raptis', 'Tsakiris', 'Triantafyllou', 'Vlachakis', 'Xanthopoulos', 'Anagnostou', 'Bakas',
  'Chatzis', 'Daskalakis', 'Efthymiou', 'Fragkos', 'Galanis', 'Kalogeropoulos', 'Lazaridis',
  'Ntoulas', 'Pantelidis', 'Rigas',
] as const

const TUR_FIRST = [
  'Emre', 'Burak', 'Mert', 'Kerem', 'Arda', 'Oğuz', 'Barış', 'Cenk', 'Serkan', 'Yusuf', 'Kaan',
  'Hakan', 'Ozan', 'Furkan', 'Eren', 'Tolga', 'Mehmet', 'Ahmet', 'Mustafa', 'Ali', 'Murat',
  'Onur', 'Volkan', 'Can', 'Deniz', 'Enes', 'Erdem', 'Gökhan', 'Halil', 'İbrahim', 'Kemal',
  'Kenan', 'Levent', 'Metin', 'Ömer', 'Orhan', 'Selim', 'Sinan', 'Tarık', 'Uğur', 'Umut',
  'Yasin', 'Yunus', 'Batuhan', 'Berkay', 'Doğukan', 'Efe', 'Emir', 'Hüseyin', 'Koray', 'Melih',
  'Oğuzhan', 'Samet', 'Taylan', 'Yiğit', 'Alper', 'Cem',
] as const

const TUR_LAST = [
  'Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Yıldız', 'Yıldırım', 'Öztürk', 'Aydın',
  'Özdemir', 'Arslan', 'Doğan', 'Kılıç', 'Aslan', 'Çetin', 'Kara', 'Koç', 'Kurt', 'Özkan',
  'Şimşek', 'Polat', 'Korkmaz', 'Özcan', 'Aksoy', 'Tekin', 'Ateş', 'Bulut', 'Güneş', 'Akın',
  'Keskin', 'Avcı', 'Uçar', 'Ünal', 'Tunç', 'Karaca', 'Toprak', 'Ergün', 'Bozkurt', 'Şen',
  'Coşkun', 'Duman', 'Gök', 'Aktaş', 'Kaplan', 'Sarı', 'Acar', 'Aydoğan', 'Taş', 'Yüksel',
  'Kalkan', 'Oral', 'Bayram', 'Erdem', 'Uysal', 'Çınar', 'Karakaya', 'Sevim', 'Durmaz',
  'Gündüz', 'Yavuz', 'Akbaş', 'Kahraman', 'Önal', 'Demirci', 'Erdoğdu',
] as const

const UKR_FIRST = [
  'Oleksandr', 'Andriy', 'Dmytro', 'Mykola', 'Serhiy', 'Vitaliy', 'Yevhen', 'Volodymyr',
  'Bohdan', 'Taras', 'Oleh', 'Artem', 'Maksym', 'Yuriy', 'Ihor', 'Roman', 'Denys', 'Vladyslav',
  'Ruslan', 'Viktor', 'Pavlo', 'Mykhailo', 'Anatoliy', 'Illia', 'Kyrylo', 'Nazar', 'Yaroslav',
  'Vadym', 'Oleksiy', 'Valeriy',
] as const

const UKR_LAST = [
  'Kovalenko', 'Bondarenko', 'Tkachenko', 'Kravchenko', 'Melnyk', 'Boyko', 'Shevchuk',
  'Polishchuk', 'Lysenko', 'Marchenko', 'Rudenko', 'Savchenko', 'Petrenko', 'Klymenko',
  'Pavlenko', 'Moroz', 'Levchenko', 'Kharchenko', 'Ponomarenko', 'Tkachuk', 'Kovalchuk',
  'Oliynyk', 'Shapoval', 'Panchenko', 'Lytvynenko', 'Kuzmenko', 'Romanenko', 'Hrytsenko',
  'Holub', 'Karpenko', 'Martynenko', 'Prykhodko', 'Sydorenko', 'Vasylenko', 'Yakovenko',
] as const

const ROU_FIRST = [
  'Andrei', 'Alexandru', 'Ionuț', 'Bogdan', 'Mihai', 'Cristian', 'Răzvan', 'Florin', 'Adrian',
  'Marius', 'Ciprian', 'Gabriel', 'Vlad', 'Ștefan', 'Nicolae', 'Denis', 'Darius', 'Dragoș',
  'Cosmin', 'Sorin', 'Robert', 'Alin', 'Radu', 'Valentin', 'Claudiu', 'Constantin', 'Tudor',
  'Rareș', 'Octavian', 'Lucian',
] as const

const ROU_LAST = [
  'Popescu', 'Ionescu', 'Dumitru', 'Stan', 'Mureșan', 'Popa', 'Pop', 'Radu', 'Stoica',
  'Munteanu', 'Constantinescu', 'Gheorghe', 'Matei', 'Ciobanu', 'Rusu', 'Moldovan', 'Lungu',
  'Dinu', 'Tănase', 'Barbu', 'Dobre', 'Florea', 'Nistor', 'Manea', 'Toma', 'Sârbu', 'Cristea',
  'Neagu', 'Oprea', 'Diaconu', 'Vasile', 'Badea', 'Avram', 'Ene', 'Dragomir', 'Ardeleanu',
  'Bălan', 'Iordache', 'Pîrvu', 'Șerban', 'Voicu', 'Zamfir', 'Mitrea', 'Grigore', 'Sandu',
  'Cojocaru', 'Nedelcu', 'Tudose',
] as const

const JPN_FIRST = [
  'Takumi', 'Daichi', 'Yuto', 'Kaito', 'Haruto', 'Sota', 'Ren', 'Riku', 'Kenta', 'Shota', 'Yuki',
  'Ryo', 'Kazuki', 'Hiroki', 'Takuya', 'Kohei', 'Yusuke', 'Tatsuya', 'Naoki', 'Shun', 'Daiki',
  'Keita', 'Yuma', 'Sho', 'Hayato', 'Kosei', 'Taiga', 'Ryota', 'Shinya', 'Masaya',
] as const

const JPN_LAST = [
  'Sato', 'Suzuki', 'Takahashi', 'Tanaka', 'Watanabe', 'Ito', 'Yamamoto', 'Nakamura',
  'Kobayashi', 'Kato', 'Yoshida', 'Yamada', 'Sasaki', 'Yamaguchi', 'Matsumoto', 'Inoue',
  'Kimura', 'Hayashi', 'Shimizu', 'Yamazaki', 'Mori', 'Abe', 'Ikeda', 'Hashimoto', 'Yamashita',
  'Ishikawa', 'Nakajima', 'Fujita', 'Ogawa', 'Goto', 'Okada', 'Hasegawa', 'Murakami', 'Kondo',
  'Ishii', 'Saito', 'Sakamoto', 'Endo', 'Aoki', 'Fujii', 'Nishimura', 'Fukuda', 'Ota',
  'Fujiwara', 'Okamoto', 'Matsuda', 'Nakagawa', 'Nakano', 'Harada', 'Tamura', 'Takeuchi',
  'Kaneko', 'Wada', 'Nakayama', 'Ishida', 'Hara', 'Shibata', 'Sakai', 'Kudo', 'Yokoyama',
  'Miyazaki', 'Miyamoto', 'Takagi', 'Ando', 'Maruyama', 'Imai', 'Takada', 'Fujimoto', 'Takeda',
] as const

const KOR_FIRST = [
  'Jun-ho', 'Min-seok', 'Seung-hyun', 'Ji-hoon', 'Tae-yang', 'Do-yoon', 'Sung-min', 'Jae-won',
  'Dong-hyun', 'Woo-jin', 'Ye-jun', 'Si-woo', 'Ha-joon', 'Joon-young', 'Kyung-ho', 'Sang-woo',
  'Min-kyu', 'Jin-woo', 'Yong-jun', 'Hyun-jun', 'Seo-jun', 'Ji-ho', 'Eun-woo', 'Gun-woo',
  'Tae-hyun',
] as const

const KOR_LAST = [
  'Kim', 'Lee', 'Park', 'Choi', 'Jung', 'Kang', 'Cho', 'Yoon', 'Jang', 'Lim', 'Han', 'Oh', 'Seo',
  'Shin', 'Kwon', 'Hwang', 'Ahn', 'Song', 'Yoo', 'Hong', 'Jeon', 'Ko', 'Moon', 'Yang', 'Bae',
  'Baek', 'Heo', 'Nam', 'Noh', 'Ha',
] as const

const GHA_FIRST = [
  'Kwame', 'Kofi', 'Kwabena', 'Kwaku', 'Yaw', 'Kojo', 'Kwasi', 'Kwadwo', 'Ebenezer', 'Emmanuel',
  'Samuel', 'Isaac', 'Joseph', 'Prince', 'Richmond', 'Bernard', 'Abdul', 'Mohammed', 'Daniel',
  'Eric', 'Frank', 'Godfred', 'Raphael', 'Felix', 'Nana', 'Kelvin', 'Ernest', 'Seth', 'Benjamin',
  'Gideon',
] as const

const GHA_LAST = [
  'Mensah', 'Owusu', 'Asante', 'Appiah', 'Osei', 'Addo', 'Ofori', 'Agyemang', 'Darko', 'Amoah',
  'Antwi', 'Acheampong', 'Opoku', 'Frimpong', 'Sarpong', 'Nkansah', 'Quaye', 'Tetteh', 'Annan',
  'Yeboah', 'Boakye', 'Adjei', 'Bonsu', 'Amponsah', 'Asamoah', 'Badu', 'Danso', 'Donkor',
  'Gyamfi', 'Kumi', 'Lartey', 'Nyarko', 'Ansah', 'Afriyie', 'Agyei', 'Akuffo', 'Amankwah',
  'Anane', 'Baah', 'Dapaah', 'Fosu', 'Kyei', 'Manu', 'Mireku', 'Obeng', 'Okyere', 'Oppong', 'Poku',
] as const

const NGA_FIRST = [
  'Chinedu', 'Emeka', 'Chukwuemeka', 'Obinna', 'Ikenna', 'Tunde', 'Femi', 'Segun', 'Ayo', 'Chidi',
  'Uche', 'Nnamdi', 'Olamide', 'Tobi', 'Kayode', 'Babajide', 'Ifeanyi', 'Chibuzor', 'Somto',
  'Tochukwu', 'Oluwaseun', 'David', 'Samuel', 'Peter', 'Michael', 'Daniel', 'Joshua', 'Emmanuel',
  'Henry', 'Paul',
] as const

const NGA_LAST = [
  'Okafor', 'Okonkwo', 'Nwosu', 'Okeke', 'Adebayo', 'Ogunleye', 'Okoro', 'Obi', 'Ibe', 'Nwankwo',
  'Chukwu', 'Okoye', 'Afolabi', 'Akinola', 'Bello', 'Dike', 'Ekwueme', 'Ezeh', 'Igwe', 'Ikeme',
  'Ndukwe', 'Nwachukwu', 'Nwafor', 'Nweke', 'Obiora', 'Odukoya', 'Ogbu', 'Ojo', 'Okon', 'Okpara',
  'Olaniyan', 'Olatunji', 'Onyekachi', 'Oyelaran', 'Udeh', 'Uzoma', 'Babatunde', 'Oyedele',
  'Salami', 'Adewale', 'Akande', 'Lawal', 'Oladipo', 'Abubakar', 'Ibrahim', 'Yusuf', 'Aliyu',
] as const

const SEN_FIRST = [
  'Moussa', 'Ibrahima', 'Cheikh', 'Mamadou', 'Ousmane', 'Abdou', 'Pape', 'Idrissa', 'Abdoulaye',
  'Alioune', 'Babacar', 'Saliou', 'Malick', 'Demba', 'Khadim', 'Modou', 'Lamine', 'Boubacar',
  'Assane', 'Mouhamed', 'Seydou', 'Aliou', 'Youssouph', 'Habib', 'Souleymane', 'Amadou', 'Fallou',
  'Ibou', 'Bassirou', 'Racine',
] as const

const SEN_LAST = [
  'Diallo', 'Ndiaye', 'Sarr', 'Diop', 'Fall', 'Faye', 'Gueye', 'Cissé', 'Sow', 'Ba', 'Diouf',
  'Niang', 'Mbaye', 'Seck', 'Thiam', 'Mendy', 'Camara', 'Dieng', 'Badji', 'Sy', 'Diatta', 'Ndoye',
  'Diagne', 'Wade', 'Samb', 'Ndour', 'Lo', 'Dramé', 'Goudiaby', 'Coly', 'Dia', 'Diaw', 'Gaye',
  'Kébé', 'Mbengue', 'Ndao', 'Niasse', 'Seye', 'Sall', 'Tall', 'Thioune',
] as const

const CIV_FIRST = [
  'Yao', 'Kouassi', 'Koffi', 'Serge', 'Wilfried', 'Franck', 'Jean-Philippe', 'Ibrahim', 'Sékou',
  'Seydou', 'Lassina', 'Abdoulaye', 'Moussa', 'Souleymane', 'Adama', 'Bakary', 'Mamadou',
  'Arouna', 'Karim', 'Ismaël', 'Hamed', 'Cheick', 'Christian', 'Nicolas', 'Junior', 'Salif',
  'Hervé', 'Yannick', 'Rodrigue', 'Aboubacar',
] as const

const CIV_LAST = [
  'Koné', 'Traoré', 'Kouassi', 'Yao', 'Bamba', 'Coulibaly', 'Ouattara', 'Kouamé', 'Konan',
  "N'Guessan", 'Kouadio', 'Tano', 'Diomandé', 'Fofana', 'Cissé', 'Sangaré', 'Doumbia', 'Diaby',
  'Dosso', 'Silué', 'Soro', 'Kanga', 'Tiéné', 'Akpa', 'Brou', 'Djédjé', 'Gnahoré', 'Kacou',
  'Kipré', 'Méité', 'Oulaï', 'Yapi', 'Zoro', 'Kragbé', 'Guéi', 'Assalé', 'Bédi', 'Dagnogo',
] as const

const CMR_FIRST = [
  'Samuel', 'Jean-Pierre', 'Vincent', 'Eric', 'Joël', 'Bryan', 'Karl', 'Christian', 'Collins',
  'Nicolas', 'Olivier', 'Pierre', 'Martin', 'Georges', 'André', 'Stéphane', 'Patrick',
  'Benjamin', 'Jean', 'Jérôme', 'Fabrice', 'Franck', 'Arnaud', 'Wilfried', 'Clinton', 'Junior',
  'Michael', 'Yvan', 'Landry', 'Serge',
] as const

const CMR_LAST = [
  'Mbarga', 'Ngono', 'Essomba', 'Abena', 'Atangana', 'Fouda', 'Manga', 'Bella', 'Owona',
  'Ndongo', 'Nana', 'Kamga', 'Tchami', 'Ngassa', 'Nlend', 'Ebosse', 'Bekolo', 'Ndzie', 'Mbida',
  'Eboa', 'Etoundi', 'Eyenga', 'Oyongo', 'Mvondo', 'Ndjeng', 'Tchakounté', 'Wooh', 'Ateba',
  'Biloa', 'Elong', 'Engoulou', 'Kotto', 'Meka', 'Mfoumou', 'Nguema', 'Ondo', 'Tsala', 'Zang',
  'Ze', 'Tchoutchoui', 'Fokou', 'Kemayou',
] as const

const MAR_FIRST = [
  'Youssef', 'Mohamed', 'Amine', 'Hamza', 'Ayoub', 'Ilias', 'Bilal', 'Karim', 'Nabil', 'Achraf',
  'Hakim', 'Sofiane', 'Yassine', 'Nayef', 'Azzedine', 'Brahim', 'Ismael', 'Oussama', 'Mehdi',
  'Younès', 'Anass', 'Zakaria', 'Soufiane', 'Adil', 'Rachid', 'Tarik', 'Walid', 'Reda', 'Omar',
  'Marouane',
] as const

const MAR_LAST = [
  'El Amrani', 'Benali', 'Bennani', 'El Idrissi', 'Tahiri', 'Mansouri', 'Chaoui', 'Ouali',
  'Bakkali', 'El Fassi', 'Alaoui', 'Zerouali', 'Rachidi', 'Haddadi', 'Lahlou', 'Ziani',
  'Bouzid', 'Belkadi', 'El Mahdi', 'Berrada', 'Tazi', 'Bouazza', 'El Khatib', 'Amrani',
  'Benjelloun', 'Cherkaoui', 'El Ouazzani', 'Filali', 'Ghazi', 'Hajji', 'Jaafari', 'Kettani',
  'Lamrani', 'Mernissi', 'Naciri', 'Rifi', 'Saidi', 'Talbi', 'Yacoubi', 'Zaki', 'El Hamdaoui',
  'Azzouzi', 'Boukhari',
] as const

/** Namenslisten je Land (Kürzel wie bei den Nationalmannschaften) */
export const NAME_POOLS: Record<string, NamePool> = {
  GER: { first: FIRST_NAMES, last: LAST_NAMES },
  AUT: { first: AUT_FIRST, last: AUT_LAST },
  SUI: { first: SUI_FIRST, last: SUI_LAST },
  LUX: { first: LUX_FIRST, last: LUX_LAST },
  LIE: { first: SUI_FIRST, last: LIE_LAST },
  NED: { first: NED_FIRST, last: NED_LAST },
  BEL: { first: BEL_FIRST, last: BEL_LAST },
  FRA: { first: FRA_FIRST, last: FRA_LAST },
  ESP: { first: ESP_FIRST, last: ESP_LAST },
  POR: { first: POR_FIRST, last: POR_LAST },
  ITA: { first: ITA_FIRST, last: ITA_LAST },
  ENG: { first: ENG_FIRST, last: ENG_LAST },
  USA: { first: USA_FIRST, last: USA_LAST },
  BRA: { first: BRA_FIRST, last: BRA_LAST },
  DEN: { first: DEN_FIRST, last: DEN_LAST },
  SWE: { first: SWE_FIRST, last: SWE_LAST },
  NOR: { first: NOR_FIRST, last: NOR_LAST },
  POL: { first: POL_FIRST, last: POL_LAST },
  CZE: { first: CZE_FIRST, last: CZE_LAST },
  HUN: { first: HUN_FIRST, last: HUN_LAST },
  CRO: { first: CRO_FIRST, last: CRO_LAST },
  SRB: { first: SRB_FIRST, last: SRB_LAST },
  BIH: { first: BIH_FIRST, last: BIH_LAST },
  KOS: { first: ALB_FIRST, last: ALB_LAST },
  ALB: { first: ALB_FIRST, last: ALB_LAST },
  GRE: { first: GRE_FIRST, last: GRE_LAST },
  TUR: { first: TUR_FIRST, last: TUR_LAST },
  UKR: { first: UKR_FIRST, last: UKR_LAST },
  ROU: { first: ROU_FIRST, last: ROU_LAST },
  JPN: { first: JPN_FIRST, last: JPN_LAST },
  KOR: { first: KOR_FIRST, last: KOR_LAST },
  GHA: { first: GHA_FIRST, last: GHA_LAST },
  NGA: { first: NGA_FIRST, last: NGA_LAST },
  SEN: { first: SEN_FIRST, last: SEN_LAST },
  CIV: { first: CIV_FIRST, last: CIV_LAST },
  CMR: { first: CMR_FIRST, last: CMR_LAST },
  MAR: { first: MAR_FIRST, last: MAR_LAST },
}

/**
 * Echte Personen (Fußball, Politik, Sport), die sich aus den Listen zufällig
 * ergeben könnten. Trifft eine Ziehung einen dieser Namen, wird neu gezogen.
 */
export const RESERVED_NAMES: ReadonlySet<string> = new Set([
  // Deutschland
  'Thomas Müller', 'Gerd Müller', 'Christoph Kramer', 'Lars Bender', 'Sven Bender', 'Timo Werner',
  'Jens Lehmann', 'Roger Schmidt', 'Oliver Baumann', 'Pascal Groß', 'Jonas Hofmann', 'Julian Brandt',
  'Nico Schulz', 'Robin Koch', 'Marius Wolf', 'Hannes Wolf', 'Maximilian Arnold', 'Marcel Schäfer',
  'Kevin Vogt', 'Marco Richter', 'Sebastian Jung', 'Benjamin Hübner', 'Arne Friedrich',
  'Marvin Friedrich', 'Timo Horn', 'Fabian Ernst', 'Jan Koller', 'Christian Fuchs',
  'Christoph Baumgartner', 'Patrick Wimmer', 'Marco Rose', 'Sebastian Hoeneß', 'Michael Ballack',
  'Philipp Lahm', 'Oliver Kahn', 'Mario Gomez', 'Sami Khedira', 'Tim Wiese', 'Robert Huth',
  'Simon Rolfes', 'Stefan Kießling', 'Max Eberl', 'Christian Streich', 'Jonas Hector',
  'Benedikt Höwedes', 'Julian Draxler', 'Bernd Leno', 'Kevin Trapp', 'Felix Magath',
  'Thomas Tuchel', 'Christian Ziege', 'Thomas Helmer', 'Stefan Reuter', 'Andreas Möller',
  'Thomas Häßler', 'Jürgen Kohler', 'Matthias Sammer', 'Christian Wörns', 'Dennis Aogo',
  'Marcel Schmelzer', 'Kevin Großkreutz', 'Mario Götze', 'Leon Goretzka', 'Lukas Podolski',
  'Jonathan Tah', 'Robin Gosens', 'David Raum', 'Niklas Süle', 'Felix Nmecha',
  'Lukas Klostermann', 'Marcel Halstenberg', 'Florian Neuhaus', 'Nils Petersen', 'Max Kruse',
  'Lennart Karl', 'Paul Wanner', 'Matthias Ginter', 'Michael Schumacher', 'Ralf Schumacher',
  'Sebastian Vettel', 'Boris Becker', 'Dirk Nowitzki', 'Markus Söder', 'Olaf Scholz',
  'Friedrich Merz', 'Christian Lindner', 'Robert Habeck', 'Karl Lauterbach', 'Stefan Raab',
  'Jürgen Klopp', 'Hans Meyer', 'Dieter Hecking', 'Frank Schmidt', 'Ralf Rangnick',
  'Michael Frank', 'Thomas Schaaf', 'Markus Weinzierl', 'Niko Kovač', 'Robert Kovač',
  // Österreich und Schweiz
  'Andreas Herzog', 'Marc Janko', 'Michael Gregoritsch', 'Florian Kainz', 'Stefan Lainer',
  'Fabian Schär', 'Fabian Frei', 'Remo Freuler', 'Nico Elvedi', 'Silvan Widmer', 'Yann Sommer',
  'Michel Aebischer', 'Fabian Rieder', 'Gregor Kobel', 'Ruben Vargas', 'Alexander Frei',
  // Niederlande und Belgien
  'Luuk de Jong', 'Siem de Jong', 'Kees Smit', 'Thomas Meunier', 'Wout Faes', 'Koen Casteels',
  // Frankreich
  'Moussa Sissoko', 'Wesley Fofana', 'Lucas Chevalier', 'Maxime Lopez', 'Jérémy Mathieu',
  'Lucas Hernandez', 'Lucas Hernández', 'Théo Hernandez', 'Moussa Diaby', 'Mathieu Debuchy',
  'Lucas Digne', 'Thomas Lemar', 'Antoine Dupont', 'Emmanuel Macron', 'Nicolas Sarkozy',
  'Romain Grosjean', 'Pierre Gasly',
  // Spanien und Lateinamerika
  'Sergio Ramos', 'Fernando Torres', 'Marcos Alonso', 'Javier Martínez', 'Raúl González',
  'Carlos Soler', 'Íñigo Martínez', 'Diego López', 'Rafael Benítez', 'Lucas Vázquez',
  'Javier Hernández', 'Rodrigo Hernández', 'Héctor Herrera', 'Héctor Moreno', 'Raúl Jiménez',
  'Raúl García', 'David García', 'Jorge Molina', 'Borja Iglesias', 'Mario Suárez', 'Luis Suárez',
  'Rafael Márquez', 'Álvaro Morata', 'Pablo Sarabia', 'Fernando Alonso', 'Carlos Sainz',
  'Rafael Nadal', 'Carlos Alcaraz', 'Pedro Sánchez', 'Diego Simeone', 'Alejandro Grimaldo',
  'Unai Simón', 'Gerard Moreno', 'Ángel Correa', 'Pau Torres', 'Jordi Alba', 'Marcos Llorente',
  'Óscar Mingueza', 'Sergio Canales', 'Pablo Fornals', 'David Silva', 'David Villa',
  // Portugal und Brasilien
  'Bruno Fernandes', 'Bernardo Silva', 'Rúben Neves', 'João Neves', 'Nuno Mendes', 'Gonçalo Ramos',
  'Diogo Costa', 'André Silva', 'Ricardo Carvalho', 'Ricardo Pereira', 'Bruno Alves', 'Rui Costa',
  'Hugo Almeida', 'Nuno Gomes', 'Tiago Mendes', 'Paulo Sousa', 'Paulo Ferreira', 'André Gomes',
  'Vítor Pereira', 'Fernando Santos', 'Tomás Araújo', 'Ricardo Quaresma', 'Pedro Gonçalves',
  'Rui Silva', 'Matheus Nunes', 'Diogo Dalot', 'João Mário', 'Danilo Pereira', 'Pedro Neto',
  'Rúben Dias', 'Thiago Silva', 'Douglas Costa', 'Diego Costa', 'Douglas Santos',
  'Gabriel Barbosa', 'Everton Ribeiro', 'Bruno Guimarães', 'Lucas Moura', 'Gabriel Martinelli',
  'Gabriel Jesus', 'Matheus Cunha', 'Luiz Gustavo', 'Rafael Leão', 'Danilo Barbosa',
  'Felipe Melo', 'Lucas Paquetá', 'Diego Ribas', 'Marcelo Vieira', 'Arthur Melo',
  'Rodrigo Caio', 'Felipe Anderson', 'Fernando Pereira', 'Bruno Henrique', 'Pedro Rocha',
  // Italien
  'Antonio Conte', 'Lorenzo Pellegrini', 'Luca Pellegrini', 'Federico Gatti', 'Marco Rossi',
  'Giuseppe Rossi', 'Lorenzo Colombo', 'Gianluca Mancini', 'Andrea Conti', 'Alessandro Costa',
  'Matteo Renzi', 'Matteo Salvini', 'Mario Draghi', 'Valentino Rossi', 'Francesco Acerbi',
  'Federico Chiesa', 'Andrea Barzagli', 'Matteo Darmian', 'Riccardo Calafiori',
  'Alessandro Florenzi', 'Antonio Candreva', 'Daniele Rugani', 'Marco Verratti',
  // England und USA
  'Owen Hargreaves', 'Callum Wilson', 'Harry Wilson', 'Jack Clarke', 'Matt Turner', 'Tyler Adams',
  'Jordan Morris', 'Antonee Robinson', 'Elliot Anderson', 'Lewis Hall', 'Archie Gray',
  'Harvey Elliott', 'Harvey Barnes', 'Ben Davies', 'Tom Davies', 'Joe Hart', 'Ben White',
  'Reece James', 'Jack Stephens', 'Lewis Cook', 'Charlie Adam', 'Tyler Miller', 'Mason Mount',
  'Owen Hughes', 'Mark Hughes', 'Jordan Hughes', 'Will Hughes', 'Callum Hughes', 'Jack Walsh',
  'Kyle Walsh', 'Tom Doyle', 'Joe Doyle', 'Callum Doyle', 'Jamie Reid', 'Ryan Reid',
  // Skandinavien
  'Mathias Jensen', 'Andreas Christensen', 'Rasmus Kristensen', 'Thomas Sørensen',
  'Martin Jørgensen', 'Mathias Jørgensen', 'Jesper Hansen', 'Mikkel Hansen', 'Oliver Christensen',
  'Morten Olsen', 'Jesper Olsen', 'Martin Laursen', 'Lucas Andersen', 'Mads Pedersen',
  'Christian Poulsen', 'Søren Larsen', 'Frederik Sørensen', 'Anders Christiansen',
  'Emil Larsen', 'Henrik Larsson', 'Sebastian Larsson', 'Hugo Larsson', 'Marcus Berg',
  'Jesper Karlsson', 'Viktor Johansson', 'Oscar Wendt', 'Gustav Svensson', 'Anders Svensson',
  'Mattias Johansson', 'Jesper Blomqvist', 'Gustav Nilsson', 'Emil Holm', 'Erik Berg',
  'Johan Larsson', 'Morten Pedersen', 'Markus Pedersen', 'Jørgen Larsen', 'Magnus Carlsen',
  'Albin Ekdal', 'Emil Forsberg', 'Viktor Lindelöf', 'Andreas Granqvist', 'Jonas Svensson',
  'Kasper Hjulmand', 'Thomas Delaney', 'Simon Kjær', 'Lars Lagerbäck', 'Erik Hamrén',
  // Polen, Tschechien, Ungarn
  'Piotr Zieliński', 'Jakub Kamiński', 'Sebastian Szymański', 'Damian Szymański',
  'Kacper Kozłowski', 'Jakub Piotrowski', 'Andrzej Duda', 'Robert Kubica', 'Mateusz Wieteska',
  'Václav Černý', 'Matěj Kovář', 'Ondřej Kolář', 'Václav Kadlec', 'Jan Novotný', 'Tomáš Kalas',
  'Ádám Nagy', 'Zsolt Nagy', 'Barnabás Varga', 'Roland Varga', 'Krisztián Németh',
  'Roland Juhász', 'Ádám Lang', 'Dominik Nagy', 'Viktor Orbán', 'Péter Magyar', 'Dániel Gazdag',
  // Balkan
  'Ivan Jurić', 'Borna Barišić', 'Ante Ćorić', 'Dario Knežević', 'Dario Šimić', 'Marko Marić',
  'Milan Jovanović', 'Strahinja Pavlović', 'Aleksandar Pavlović', 'Ivan Ilić', 'Filip Kostić',
  'Andrija Živković', 'Nikola Milenković', 'Nemanja Matić', 'Stefan Mitrović',
  'Aleksandar Mitrović', 'Branislav Ivanović', 'Predrag Rajković', 'Marko Grujić',
  'Miloš Veljković', 'Zoran Tošić', 'Lazar Marković', 'Filip Mladenović', 'Stefan Savić',
  'Vladimir Stojković', 'Ivan Obradović', 'Srđan Babić', 'Luka Ilić', 'Nikola Jokić',
  'Adnan Kovačević', 'Armin Hodžić', 'Jasmin Kurtić', 'Ajdin Hrustić', 'Edin Višća',
  'Ervin Zukanović', 'Valon Berisha', 'Mergim Berisha', 'Ermal Krasniqi', 'Liridon Krasniqi',
  'Lirim Kastrati', 'Ylber Ramadani', 'Mirlind Daku', 'Astrit Selmani', 'Agon Mehmeti',
  'Edi Rama', 'Ardit Gashi', 'Ivan Perišić', 'Luka Modrić', 'Mario Mandžukić', 'Josip Stanišić',
  'Marko Pjaca', 'Toni Kroos', 'Nikola Vlašić', 'Ante Budimir', 'Mario Pašalić', 'Luka Jović',
  'Dejan Lovren', 'Domagoj Vida', 'Marin Pongračić', 'Josip Juranović', 'Bruno Petković',
  // Griechenland, Türkei, Ukraine, Rumänien
  'Burak Yılmaz', 'Barış Yılmaz', 'Kenan Yıldız', 'Arda Güler', 'Ömer Toprak', 'Enes Ünal',
  'Umut Bulut', 'Mustafa Doğan', 'Onur Bulut', 'Kaan Kurt', 'Uğurcan Çakır', 'Ali Koç',
  'Emre Can', 'Hakan Çalhanoğlu', 'Mert Müldür', 'Cenk Tosun', 'Kerem Demirbay',
  'Viktor Kovalenko', 'Yevhen Levchenko', 'Denys Boyko', 'Oleksandr Zinchenko',
  'Nicolae Stanciu', 'Răzvan Marin', 'Marius Marin', 'Adrian Ilie', 'Ionuț Radu',
  'Florin Andone', 'Bogdan Stancu', 'Giorgos Georgiou', 'Christos Tzolis', 'Petros Mantalos',
  // Asien
  'Hiroki Ito', 'Tatsuya Ito', 'Keita Endo', 'Hiroki Sakai', 'Yuki Kobayashi', 'Yuma Suzuki',
  'Daichi Hayashi', 'Hiroki Abe', 'Daichi Kamada', 'Takumi Minamino', 'Kaito Mizuta',
  'Hyun-jun Yang', 'Seung-hyun Jung', 'Dong-hyun Kim', 'Ji-ho Kim',
  // Afrika
  'Kelvin Yeboah', 'Richmond Boakye', 'Kofi Annan', 'Nana Addo', 'Eric Addo', 'Emmanuel Frimpong',
  'Kwasi Appiah', 'Isaac Boakye', 'Frank Acheampong', 'Samuel Owusu', 'Kwadwo Asamoah',
  'Peter Obi', 'Uche Okafor', 'Ayo Akinola', 'Abdou Diallo', 'Habib Diallo', 'Idrissa Gueye',
  'Pape Gueye', 'Lamine Gueye', 'Demba Ba', 'Pape Diop', 'Moussa Sow', 'Moussa Ndiaye',
  'Ibrahima Mbaye', 'Pape Sarr', 'Abdoulaye Seck', 'Lamine Camara', 'Aliou Cissé',
  'Abdoulaye Wade', 'Abdou Diouf', 'Mamadou Dia', 'Amadou Ba', 'Fallou Diagne', 'Racine Coly',
  'Bassirou Faye', 'Arouna Koné', 'Bakary Koné', 'Hamed Traoré', 'Ibrahim Traoré',
  'Lassina Traoré', 'Seydou Doumbia', 'Souleymane Bamba', 'Karim Konaté', 'Adama Traoré',
  'Ismaël Diomandé', 'Christian Kouamé', 'Wilfried Kanga', 'Hervé Koffi', 'Moussa Diallo',
  'Mamadou Diallo', 'Yves Bissouma', 'Mohamed Salah', 'Oussama El Idrissi', 'Ilias Akhomach',
])
