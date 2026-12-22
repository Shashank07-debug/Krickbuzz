package com.krikbuzz.krikbuzz_live_backend.dto.response;


import com.krikbuzz.krikbuzz_live_backend.entity.User;
import com.krikbuzz.krikbuzz_live_backend.enums.Role;

public record UserDto(Long id, String email, String name, Role role) {

    public static UserDto from(User user) {
        return new UserDto(user.getId(), user.getEmail(), user.getName(), user.getRole());
    }
}
