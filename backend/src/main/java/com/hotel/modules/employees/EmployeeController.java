package com.hotel.modules.employees;

import com.hotel.common.exception.ApiException;
import com.hotel.modules.hotel.HotelContextService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/employees")
@RequiredArgsConstructor
public class EmployeeController {

    private final EmployeeRepository employees;
    private final HotelContextService context;

    public record EmployeeDto(Long id, Long hotelId, String firstName, String lastName,
                              String email, String phone, String role, boolean active) {
        static EmployeeDto of(Employee e) {
            return new EmployeeDto(e.getId(), e.getHotelId(), e.getFirstName(), e.getLastName(),
                    e.getEmail(), e.getPhone(), e.getRole(), e.isActive());
        }
    }

    public record EmployeeRequest(@NotBlank String firstName, @NotBlank String lastName,
                                  String email, String phone, String role, Boolean active) {}

    @GetMapping
    public List<EmployeeDto> list() {
        return employees.findByHotelId(context.currentHotelId()).stream().map(EmployeeDto::of).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public EmployeeDto create(@Valid @RequestBody EmployeeRequest req) {
        Employee e = new Employee();
        e.setHotelId(context.currentHotelId());
        apply(e, req);
        return EmployeeDto.of(employees.save(e));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public EmployeeDto update(@PathVariable Long id, @Valid @RequestBody EmployeeRequest req) {
        Employee e = employee(id);
        apply(e, req);
        return EmployeeDto.of(employees.save(e));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public void delete(@PathVariable Long id) {
        Employee e = employee(id);
        e.setActive(false);
        employees.save(e);
    }

    private Employee employee(Long id) {
        return employees.findById(id).orElseThrow(() -> ApiException.notFound("Employee", id));
    }

    private void apply(Employee e, EmployeeRequest req) {
        e.setFirstName(req.firstName());
        e.setLastName(req.lastName());
        e.setEmail(req.email());
        e.setPhone(req.phone());
        e.setRole(req.role());
        if (req.active() != null) e.setActive(req.active());
    }
}
