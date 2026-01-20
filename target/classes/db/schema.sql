CREATE DATABASE IF NOT EXISTS ocean_view CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE ocean_view;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(40) NOT NULL UNIQUE,
  password_hash VARBINARY(32) NOT NULL,
  salt VARBINARY(16) NOT NULL,
  role ENUM('ADMIN','CUSTOMER') NOT NULL DEFAULT 'ADMIN',
  guest_id INT NULL,
  CONSTRAINT fk_users_guest FOREIGN KEY (guest_id) REFERENCES guests(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS guests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  address VARCHAR(120) NOT NULL,
  contact VARCHAR(20) NOT NULL
);

CREATE TABLE IF NOT EXISTS rooms (
  id INT AUTO_INCREMENT PRIMARY KEY,
  room_number INT NOT NULL UNIQUE,
  room_type ENUM('STANDARD','DELUXE','SUITE') NOT NULL,
  rate DECIMAL(10,2) NOT NULL CHECK (rate >= 0),
  status ENUM('AVAILABLE','OCCUPIED','MAINTENANCE') NOT NULL DEFAULT 'AVAILABLE'
);

CREATE TABLE IF NOT EXISTS reservations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  reservation_number VARCHAR(20) NOT NULL UNIQUE,
  guest_id INT NOT NULL,
  room_id INT NOT NULL,
  check_in DATE NOT NULL,
  check_out DATE NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  total DECIMAL(10,2) DEFAULT NULL,
  CONSTRAINT fk_res_guest FOREIGN KEY (guest_id) REFERENCES guests(id) ON DELETE RESTRICT,
  CONSTRAINT fk_res_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE RESTRICT,
  CONSTRAINT ck_dates CHECK (check_out > check_in)
);

INSERT INTO rooms (room_number, room_type, rate, status) VALUES
(101,'STANDARD',12000,'AVAILABLE'),
(102,'STANDARD',12000,'AVAILABLE'),
(201,'DELUXE',18000,'AVAILABLE'),
(202,'DELUXE',18000,'AVAILABLE'),
(301,'SUITE',30000,'AVAILABLE')
ON DUPLICATE KEY UPDATE rate=VALUES(rate);

-- Seed admin
INSERT INTO users(username, password_hash, salt, role)
VALUES('admin', UNHEX('3d2b1e75f9b809182c9ba533cae85fe3238bca0f3d10d5053ad341ed7cb14091'), UNHEX('536030d88756fbf47c8d4a8a402ac636'), 'ADMIN')
ON DUPLICATE KEY UPDATE username=username;

DROP FUNCTION IF EXISTS fn_nights;
DELIMITER $$
CREATE FUNCTION fn_nights(p_in DATE, p_out DATE) RETURNS INT
DETERMINISTIC
BEGIN
  RETURN DATEDIFF(p_out, p_in);
END$$
DELIMITER ;

DROP TRIGGER IF EXISTS trg_reservations_no_overlap;
DELIMITER $$
CREATE TRIGGER trg_reservations_no_overlap
BEFORE INSERT ON reservations
FOR EACH ROW
BEGIN
  DECLARE cnt INT;
  SELECT COUNT(*) INTO cnt FROM reservations r
   WHERE r.room_id = NEW.room_id
     AND NOT (NEW.check_out <= r.check_in OR NEW.check_in >= r.check_out);
  IF cnt > 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Booking conflict: room is already reserved in this period';
  END IF;
END$$
DELIMITER ;

DROP PROCEDURE IF EXISTS sp_create_reservation;
DELIMITER $$
CREATE PROCEDURE sp_create_reservation(
    IN p_res_no VARCHAR(20),
    IN p_guest_id INT,
    IN p_room_type VARCHAR(20),
    IN p_check_in DATE,
    IN p_check_out DATE,
    OUT p_new_id INT
)
BEGIN
  DECLARE v_room_id INT;
  SELECT rm.id INTO v_room_id
  FROM rooms rm
  WHERE rm.room_type = p_room_type
    AND rm.status = 'AVAILABLE'
    AND NOT EXISTS (
      SELECT 1 FROM reservations r
       WHERE r.room_id = rm.id
         AND NOT (p_check_out <= r.check_in OR p_check_in >= r.check_out)
    )
  ORDER BY rm.room_number LIMIT 1;
  IF v_room_id IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'No available room for selected dates/type';
  END IF;
  INSERT INTO reservations(reservation_number, guest_id, room_id, check_in, check_out)
  VALUES(p_res_no, p_guest_id, v_room_id, p_check_in, p_check_out);
  SET p_new_id = LAST_INSERT_ID();
END$$
DELIMITER ;

DROP PROCEDURE IF EXISTS sp_update_reservation;
DELIMITER $$
CREATE PROCEDURE sp_update_reservation(
    IN p_res_no VARCHAR(20),
    IN p_room_type VARCHAR(20),
    IN p_check_in DATE,
    IN p_check_out DATE
)
BEGIN
  DECLARE v_room_id INT; DECLARE v_res_id INT;
  SELECT id INTO v_res_id FROM reservations WHERE reservation_number=p_res_no;
  IF v_res_id IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Reservation not found'; END IF;
  SELECT rm.id INTO v_room_id
  FROM rooms rm
  WHERE rm.room_type = p_room_type
    AND rm.status = 'AVAILABLE'
    AND NOT EXISTS (
      SELECT 1 FROM reservations r
       WHERE r.room_id = rm.id AND r.id <> v_res_id
         AND NOT (p_check_out <= r.check_in OR p_check_in >= r.check_out)
    )
  ORDER BY rm.room_number LIMIT 1;
  IF v_room_id IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'No available room for selected dates/type';
  END IF;
  UPDATE reservations SET room_id=v_room_id, check_in=p_check_in, check_out=p_check_out WHERE id=v_res_id;
END$$
DELIMITER ;

DROP PROCEDURE IF EXISTS sp_delete_reservation;
DELIMITER $$
CREATE PROCEDURE sp_delete_reservation(IN p_res_no VARCHAR(20))
BEGIN
  DELETE FROM reservations WHERE reservation_number=p_res_no;
END$$
DELIMITER ;

DROP PROCEDURE IF EXISTS sp_update_rate;
DELIMITER $$
CREATE PROCEDURE sp_update_rate(IN p_room_type VARCHAR(20), IN p_rate DECIMAL(10,2))
BEGIN
  UPDATE rooms SET rate=p_rate WHERE room_type=p_room_type;
END$$
DELIMITER ;
