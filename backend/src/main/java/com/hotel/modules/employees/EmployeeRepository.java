package com.hotel.modules.employees;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import com.hotel.modules.employees.Employee;

public interface EmployeeRepository extends JpaRepository<Employee, Long> {
    List<Employee> findByHotelId(Long hotelId);
}
